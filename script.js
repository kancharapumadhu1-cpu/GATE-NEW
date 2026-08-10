// ==========================================
// Application State & Constants
// ==========================================
let STATE = {
    startDate: '2026-08-12',
    tasks: [],
    streak: 0,
    maxStreak: 0,
    reminderSettings: {
        dayBefore: true,
        before: true,
        exact: true,
        overdue: true,
        sound: true
    },
    sentNotifications: {},
    theme: 'dark'
};

const STORAGE_KEY = 'gac_study_planner_state';

// Schedules definition
const SCHEDULES = {
    normal: [
        { timeStart: '05:00', timeEnd: '06:00', name: 'GATE Preparation', category: 'gate' },
        { timeStart: '06:00', timeEnd: '07:00', name: 'Coding Practice', category: 'coding' },
        { timeStart: '17:30', timeEnd: '18:00', name: 'Daily Work', category: 'work' },
        { timeStart: '19:00', timeEnd: '20:00', name: 'Coding Practice', category: 'coding' },
        { timeStart: '20:30', timeEnd: '21:00', name: 'Daily Work', category: 'work' },
        { timeStart: '21:00', timeEnd: '22:00', name: 'GATE Preparation', category: 'gate' }
    ],
    sundayHoliday: [
        { timeStart: '06:00', timeEnd: '08:00', name: 'Coding Practice', category: 'coding' },
        { timeStart: '10:00', timeEnd: '12:00', name: 'GATE Preparation', category: 'gate' },
        { timeStart: '16:00', timeEnd: '17:00', name: 'Coding Practice', category: 'coding' },
        { timeStart: '17:00', timeEnd: '18:00', name: 'GATE Preparation', category: 'gate' }
    ]
};

// ==========================================
// Helper Utility Functions
// ==========================================
function formatDate(date) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

function formatDateFriendly(dateStr) {
    const date = new Date(dateStr + 'T00:00:00');
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getDayName(dateStr) {
    const date = new Date(dateStr + 'T00:00:00');
    return date.toLocaleDateString('en-US', { weekday: 'long' });
}

function isExamDay(dateStr) {
    const date = new Date(dateStr + 'T00:00:00');
    const examStart = new Date('2026-09-03T00:00:00');
    const examEnd = new Date('2026-09-08T00:00:00');
    return date >= examStart && date <= examEnd;
}

function isSundayOrHoliday(dateStr) {
    const date = new Date(dateStr + 'T00:00:00');
    if (date.getDay() === 0) return true; // Sunday
    if (dateStr.endsWith('-08-15')) return true; // Independence Day
    return false;
}

function getScheduleForDay(isSundayHoliday) {
    return isSundayHoliday ? SCHEDULES.sundayHoliday : SCHEDULES.normal;
}

function getNextAvailableStudyDay(fromDateStr) {
    let date = new Date(fromDateStr + 'T00:00:00');
    while (true) {
        date.setDate(date.getDate() + 1);
        const dateStr = formatDate(date);
        if (!isExamDay(dateStr)) {
            return dateStr;
        }
    }
}

// ==========================================
// State Management & Storage
// ==========================================
function loadState() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
        try {
            STATE = JSON.parse(saved);
            // Sync setting checkboxes to loaded state
            document.getElementById('reminder-day-before').checked = STATE.reminderSettings.dayBefore;
            document.getElementById('reminder-before').checked = STATE.reminderSettings.before;
            document.getElementById('reminder-exact').checked = STATE.reminderSettings.exact;
            document.getElementById('reminder-overdue').checked = STATE.reminderSettings.overdue;
            document.getElementById('setting-sound').checked = STATE.reminderSettings.sound;
            document.getElementById('start-date-input').value = STATE.startDate;
            
            // Set theme
            document.documentElement.setAttribute('data-theme', STATE.theme || 'dark');
        } catch (e) {
            console.error('Error parsing saved state, resetting...', e);
            resetState();
        }
    } else {
        resetState();
    }
}

function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(STATE));
}

function resetState() {
    const defaultStartDate = '2026-08-12';
    STATE = {
        startDate: defaultStartDate,
        tasks: [],
        streak: 0,
        maxStreak: 0,
        reminderSettings: {
            dayBefore: true,
            before: true,
            exact: true,
            overdue: true,
            sound: true
        },
        sentNotifications: {},
        theme: 'dark'
    };
    generateSchedule(defaultStartDate);
    saveState();
}

function generateSchedule(startDateStr) {
    const start = new Date(startDateStr + 'T00:00:00');
    const tasks = [];
    let studyDayCount = 0;
    let currentDate = new Date(start);
    
    // We generate exactly 21 study days
    while (studyDayCount < 21) {
        const dateStr = formatDate(currentDate);
        
        if (!isExamDay(dateStr)) {
            studyDayCount++;
            const isSpec = isSundayOrHoliday(dateStr);
            const daySchedule = getScheduleForDay(isSpec);
            
            daySchedule.forEach(t => {
                tasks.push({
                    id: `${dateStr}_${t.timeStart.replace(':', '')}_${t.category}`,
                    date: dateStr,
                    studyDayNum: studyDayCount,
                    name: t.name,
                    timeStart: t.timeStart,
                    timeEnd: t.timeEnd,
                    category: t.category,
                    status: 'pending', // pending, finished, missed, rescheduled
                    originalDate: dateStr,
                    rescheduledCount: 0
                });
            });
        }
        currentDate.setDate(currentDate.getDate() + 1);
    }
    
    STATE.startDate = startDateStr;
    STATE.tasks = tasks;
    STATE.streak = 0;
    STATE.maxStreak = 0;
    STATE.sentNotifications = {};
    saveState();
}

// ==========================================
// Missed-Task Engine
// ==========================================
function checkMissedTasks() {
    const now = new Date();
    const todayStr = formatDate(now);
    const currentTimeStr = now.toTimeString().substring(0, 5); // "HH:MM"
    let stateChanged = false;

    STATE.tasks.forEach(task => {
        if (task.status === 'pending') {
            const isPastDay = task.date < todayStr;
            const isTodayPastTime = task.date === todayStr && task.timeEnd <= currentTimeStr;

            if (isPastDay || isTodayPastTime) {
                task.status = 'missed';
                stateChanged = true;
                
                // Trigger toast warning
                const pendingDays = calculatePendingDays(task);
                showToast(`⚠️ You have missed ${task.name} for ${pendingDays} days.`, 'warning');
            }
        }
    });

    if (stateChanged) {
        recalculateStreak();
        saveState();
    }
}

function calculatePendingDays(task) {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const orig = new Date(task.originalDate + 'T00:00:00');
    const diffTime = now - orig;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays > 0 ? diffDays : 1; // Minimum 1 day if checked past scheduled time
}

// ==========================================
// Streaks & Progress Calculator
// ==========================================
function recalculateStreak() {
    const now = new Date();
    const todayStr = formatDate(now);
    
    // Group tasks by date
    const tasksByDate = {};
    STATE.tasks.forEach(task => {
        if (!tasksByDate[task.date]) {
            tasksByDate[task.date] = [];
        }
        tasksByDate[task.date].push(task);
    });

    // Extract unique dates of active study days that have occurred
    const studyDates = Object.keys(tasksByDate).sort();
    let currentStreak = 0;
    
    // Iterate backwards starting from yesterday
    // (If today's study tasks are already fully completed, we can count today too!)
    let checkDateObj = new Date(now);
    
    while (true) {
        const checkDateStr = formatDate(checkDateObj);
        
        // Skip exam days
        if (isExamDay(checkDateStr)) {
            checkDateObj.setDate(checkDateObj.getDate() - 1);
            continue;
        }

        // If the check date is before our planner start date, stop
        if (checkDateStr < STATE.startDate) {
            break;
        }

        const dayTasks = tasksByDate[checkDateStr] || [];
        if (dayTasks.length === 0) {
            // Not a study day, but before end, skip
            checkDateObj.setDate(checkDateObj.getDate() - 1);
            continue;
        }

        const isToday = checkDateStr === todayStr;
        const allFinished = dayTasks.every(t => t.status === 'finished');
        const anyMissed = dayTasks.some(t => t.status === 'missed');

        if (isToday) {
            // For today: if they completed everything, increment streak.
            // If they missed something today, the streak is broken.
            // If it's still ongoing (some pending, no missed), we don't count today, but streak is alive.
            if (allFinished) {
                currentStreak++;
            } else if (anyMissed) {
                break; // Broken streak
            }
        } else {
            // For past days: all must be finished. If anything is missed or pending, streak breaks.
            if (allFinished) {
                currentStreak++;
            } else {
                break; // Broken streak
            }
        }

        // Move to previous day
        checkDateObj.setDate(checkDateObj.getDate() - 1);
    }

    STATE.streak = currentStreak;
    if (currentStreak > (STATE.maxStreak || 0)) {
        STATE.maxStreak = currentStreak;
    }
}

// ==========================================
// Sound & Toast Feedback
// ==========================================
function playChime() {
    if (!STATE.reminderSettings.sound) return;
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        
        // Sweet double note
        const playNote = (freq, start, duration) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, start);
            
            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(0.2, start + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
            
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + duration);
        };
        
        playNote(523.25, ctx.currentTime, 0.3); // C5
        playNote(659.25, ctx.currentTime + 0.1, 0.4); // E5
    } catch (e) {
        console.warn('Audio context error:', e);
    }
}

function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let icon = '🎉';
    if (type === 'warning') icon = '⚠️';
    if (type === 'danger') icon = '🛑';
    
    toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
    container.appendChild(toast);
    
    setTimeout(() => {
        toast.classList.add('slide-out');
        toast.addEventListener('animationend', () => {
            toast.remove();
        });
    }, 4000);
}

// ==========================================
// Notification API Scheduler
// ==========================================
function sendNotification(title, body) {
    if (Notification.permission === 'granted') {
        if (navigator.serviceWorker && navigator.serviceWorker.controller) {
            navigator.serviceWorker.controller.postMessage({
                type: 'SHOW_NOTIFICATION',
                title: title,
                options: {
                    body: body,
                    icon: '/static/images/icon-192.png',
                    badge: '/static/images/icon-192.png',
                    vibrate: [200, 100, 200]
                }
            });
        } else {
            new Notification(title, {
                body: body,
                icon: '/static/images/icon-192.png'
            });
        }
    }
}

function processReminders() {
    if (Notification.permission !== 'granted') return;

    const now = new Date();
    const todayStr = formatDate(now);
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = formatDate(tomorrow);

    const currentTimeMinutes = now.getHours() * 60 + now.getMinutes();

    STATE.tasks.forEach(task => {
        // ID tag for specific notification triggers
        const keyDayBefore = `${task.id}_daybefore`;
        const keyBefore = `${task.id}_before`;
        const keyExact = `${task.id}_exact`;
        const keyOverdue = `${task.id}_overdue`;

        // 1. One Day Before (at 8:00 PM)
        if (STATE.reminderSettings.dayBefore && !STATE.sentNotifications[keyDayBefore]) {
            if (task.date === tomorrowStr && now.getHours() >= 20) {
                sendNotification(
                    '🔔 Study Session Tomorrow',
                    `Reminder: Tomorrow you have ${task.name} at ${task.timeStart}.`
                );
                STATE.sentNotifications[keyDayBefore] = true;
                saveState();
            }
        }

        // Only process time triggers for today's tasks
        if (task.date === todayStr) {
            const [startHour, startMin] = task.timeStart.split(':').map(Number);
            const taskStartMinutes = startHour * 60 + startMin;

            // 2. Shortly before (15 minutes before)
            if (STATE.reminderSettings.before && !STATE.sentNotifications[keyBefore]) {
                if (currentTimeMinutes >= taskStartMinutes - 15 && currentTimeMinutes < taskStartMinutes) {
                    sendNotification(
                        '⏰ Session Starting Soon',
                        `${task.name} starts in 15 minutes at ${task.timeStart}.`
                    );
                    STATE.sentNotifications[keyBefore] = true;
                    saveState();
                }
            }

            // 3. Exactly at start time
            if (STATE.reminderSettings.exact && !STATE.sentNotifications[keyExact]) {
                if (currentTimeMinutes >= taskStartMinutes && currentTimeMinutes < taskStartMinutes + 5) {
                    sendNotification(
                        '⏰ Time to Study!',
                        `${task.name} time! Start your practice now.`
                    );
                    STATE.sentNotifications[keyExact] = true;
                    saveState();
                }
            }

            // 4. Overdue Warning (15 minutes after start time if still pending)
            if (STATE.reminderSettings.overdue && !STATE.sentNotifications[keyOverdue]) {
                if (task.status === 'pending' && currentTimeMinutes >= taskStartMinutes + 15) {
                    sendNotification(
                        '⚠️ Session Overdue',
                        `You haven't completed ${task.name} yet.`
                    );
                    STATE.sentNotifications[keyOverdue] = true;
                    saveState();
                }
            }
        }
    });
}

function updateNotificationButton() {
    const btn = document.getElementById('btn-request-notification');
    if (!btn) return;

    if (!('Notification' in window)) {
        btn.textContent = 'Not Supported';
        btn.disabled = true;
        return;
    }

    if (Notification.permission === 'granted') {
        btn.textContent = 'Enabled ✅';
        btn.className = 'btn btn-secondary';
        btn.disabled = true;
    } else if (Notification.permission === 'denied') {
        btn.textContent = 'Blocked ❌';
        btn.className = 'btn btn-secondary';
    } else {
        btn.textContent = 'Enable Notifications';
        btn.className = 'btn btn-primary';
    }
}

// ==========================================
// User Interaction & Handlers
// ==========================================
function toggleTaskCompletion(taskId, checked) {
    const task = STATE.tasks.find(t => t.id === taskId);
    if (!task) return;

    if (checked) {
        task.status = 'finished';
        playChime();
        showToast(`🎉 Great! ${task.name} completed.`, 'success');
    } else {
        // If it was past, return to missed or check time
        const now = new Date();
        const todayStr = formatDate(now);
        const currentTimeStr = now.toTimeString().substring(0, 5);
        
        if (task.date < todayStr || (task.date === todayStr && task.timeEnd <= currentTimeStr)) {
            task.status = 'missed';
        } else {
            task.status = 'pending';
        }
    }
    
    recalculateStreak();
    saveState();
    updateUI();
}

function practicePendingTask(taskId) {
    const task = STATE.tasks.find(t => t.id === taskId);
    if (!task) return;

    const now = new Date();
    const todayStr = formatDate(now);
    const currentTimeStr = now.toTimeString().substring(0, 5); // "HH:MM"

    // Only allow practicing a missed task if we are currently AT or PAST
    // the task's scheduled start time on ANY day (makeup session).
    // The key rule: today must be >= the task's original date,
    // AND if we're practicing it on the original date, the current time must be >= timeStart.
    const isMakeupDay = todayStr > task.originalDate; // Past day — always allowed (it's makeup)
    const isSameDayOnTime = todayStr === task.originalDate && currentTimeStr >= task.timeStart;

    if (!isMakeupDay && !isSameDayOnTime) {
        // Too early — the session hasn't started yet on its scheduled day
        showToast(
            `⏰ Too early! "${task.name}" is scheduled at ${task.timeStart} on ${formatDateFriendly(task.originalDate)}. You can only mark it done at or after that time.`,
            'warning'
        );
        return;
    }

    task.status = 'finished';
    playChime();
    showToast(`🎉 Finished missed task: ${task.name}!`, 'success');
    
    recalculateStreak();
    saveState();
    updateUI();
}

function skipPendingTask(taskId) {
    const task = STATE.tasks.find(t => t.id === taskId);
    if (!task) return;

    task.status = 'skipped';
    showToast(`Task skipped.`, 'secondary');
    
    recalculateStreak();
    saveState();
    updateUI();
}

function reschedulePendingTask(taskId) {
    const task = STATE.tasks.find(t => t.id === taskId);
    if (!task) return;

    const nextDay = getNextAvailableStudyDay(task.date);
    
    // Check if duplicate rescheduled task already exists on target day
    const duplicate = STATE.tasks.find(t => t.date === nextDay && t.name === task.name && t.originalDate === task.originalDate);
    
    if (duplicate) {
        showToast(`Task is already rescheduled to ${formatDateFriendly(nextDay)}.`, 'warning');
        return;
    }

    // Mark original as rescheduled
    task.status = 'rescheduled';

    // Insert new task to tomorrow
    const newId = `${nextDay}_rescheduled_${Date.now()}`;
    STATE.tasks.push({
        id: newId,
        date: nextDay,
        studyDayNum: task.studyDayNum, // keep study day mapping reference
        name: task.name,
        timeStart: task.timeStart,
        timeEnd: task.timeEnd,
        category: task.category,
        status: 'pending',
        originalDate: task.originalDate,
        rescheduledCount: (task.rescheduledCount || 0) + 1
    });

    showToast(`📅 Task rescheduled to ${formatDateFriendly(nextDay)}.`, 'success');
    
    recalculateStreak();
    saveState();
    updateUI();
}

// ==========================================
// UI Rendering Engine
// ==========================================
function updateUI() {
    const now = new Date();
    const todayStr = formatDate(now);
    const dayName = getDayName(todayStr);
    
    // Update Dashboard Header
    document.getElementById('current-day-name').textContent = dayName;
    document.getElementById('current-date-string').textContent = formatDateFriendly(todayStr);
    document.getElementById('streak-count').textContent = STATE.streak;

    // Calculate Overall Stats
    const totalTasks = STATE.tasks.filter(t => t.status !== 'skipped').length;
    const completedTasks = STATE.tasks.filter(t => t.status === 'finished').length;
    const missedTasks = STATE.tasks.filter(t => t.status === 'missed').length;
    const rescheduledTasks = STATE.tasks.filter(t => t.status === 'rescheduled').length;
    const progressPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    document.getElementById('overall-progress-text').textContent = `${progressPct}%`;
    document.getElementById('overall-progress-bar').style.width = `${progressPct}%`;

    // Today's specific schedule details
    const isTodayExam = isExamDay(todayStr);
    const examBanner = document.getElementById('dashboard-exam-banner');
    const todayScheduleType = document.getElementById('today-schedule-type');
    const todayTasksList = document.getElementById('today-tasks-list');

    if (isTodayExam) {
        examBanner.style.display = 'flex';
        todayScheduleType.textContent = 'Exam Mode';
        todayTasksList.innerHTML = '<div class="empty-state">🎓 Study routine paused. Focus on your exams!</div>';
        
        document.getElementById('coding-today-status').textContent = 'Paused';
        document.getElementById('gate-today-status').textContent = 'Paused';
        document.getElementById('work-today-status').textContent = 'Paused';
    } else {
        examBanner.style.display = 'none';
        const isSpec = isSundayOrHoliday(todayStr);
        todayScheduleType.textContent = isSpec ? 'Sunday/Holiday routine' : 'Normal routine';

        // Filter today's tasks
        const todayTasks = STATE.tasks.filter(t => t.date === todayStr);
        
        if (todayTasks.length === 0) {
            todayTasksList.innerHTML = `<div class="empty-state">📅 Plan hasn't started yet. First day: ${formatDateFriendly(STATE.startDate)}</div>`;
            document.getElementById('coding-today-status').textContent = '-';
            document.getElementById('gate-today-status').textContent = '-';
            document.getElementById('work-today-status').textContent = '-';
        } else {
            // Render today's tasks
            let html = '';
            todayTasks.forEach(task => {
                const isFinished = task.status === 'finished';
                const statusTag = task.status !== 'pending' ? `<span class="task-status-tag ${task.status}">${task.status}</span>` : '';
                
                html += `
                    <div class="today-task-row">
                        <div class="task-label-group">
                            <label class="custom-checkbox">
                                <input type="checkbox" ${isFinished ? 'checked' : ''} onchange="toggleTaskCompletion('${task.id}', this.checked)">
                                <span class="checkmark"></span>
                            </label>
                            <div class="task-info-block">
                                <span class="task-name-text" style="${isFinished ? 'text-decoration: line-through; opacity: 0.6;' : ''}">${task.name}</span>
                                <span class="task-time-text">${task.timeStart} - ${task.timeEnd}</span>
                            </div>
                        </div>
                        <div class="task-badge-group">
                            <span class="task-category-tag ${task.category}">${task.category}</span>
                            ${statusTag}
                        </div>
                    </div>
                `;
            });
            todayTasksList.innerHTML = html;

            // Categories counters for today
            const cats = { coding: { total: 0, done: 0 }, gate: { total: 0, done: 0 }, work: { total: 0, done: 0 } };
            todayTasks.forEach(t => {
                if (cats[t.category]) {
                    cats[t.category].total++;
                    if (t.status === 'finished') cats[t.category].done++;
                }
            });

            document.getElementById('coding-today-status').textContent = `${cats.coding.done}/${cats.coding.total} completed`;
            document.getElementById('gate-today-status').textContent = `${cats.gate.done}/${cats.gate.total} completed`;
            document.getElementById('work-today-status').textContent = `${cats.work.done}/${cats.work.total} completed`;
        }
    }

    // Current and Upcoming Tasks Timelines
    renderTimeline(todayStr, isTodayExam);

    // Render Calendar
    renderCalendar();

    // Render Pending
    renderPendingList();

    // Render Progress Analytics
    renderAnalytics(totalTasks, completedTasks, missedTasks, rescheduledTasks);
}

function renderTimeline(todayStr, isTodayExam) {
    const currentTitle = document.getElementById('current-task-title');
    const currentTimeText = document.getElementById('current-task-time');
    const currentAction = document.getElementById('current-task-action');
    const nextTitle = document.getElementById('next-task-title');
    const nextTimeText = document.getElementById('next-task-time');

    if (isTodayExam) {
        currentTitle.textContent = '🎓 Exams Ongoing';
        currentTimeText.textContent = 'September 3 - 8, 2026';
        currentAction.style.display = 'none';
        nextTitle.textContent = 'Study resumes after exams';
        nextTimeText.textContent = 'September 9, 2026';
        return;
    }

    const todayTasks = STATE.tasks.filter(t => t.date === todayStr);
    
    if (todayTasks.length === 0) {
        currentTitle.textContent = 'Study routine starts Aug 12';
        currentTimeText.textContent = '-';
        currentAction.style.display = 'none';
        nextTitle.textContent = '-';
        nextTimeText.textContent = '-';
        return;
    }

    const now = new Date();
    const currentTimeStr = now.toTimeString().substring(0, 5); // "HH:MM"

    let activeTask = null;
    let upcomingTask = null;

    // Sort today's tasks chronologically
    todayTasks.sort((a, b) => a.timeStart.localeCompare(b.timeStart));

    for (let i = 0; i < todayTasks.length; i++) {
        const task = todayTasks[i];
        if (currentTimeStr >= task.timeStart && currentTimeStr < task.timeEnd) {
            activeTask = task;
            upcomingTask = todayTasks[i + 1] || null;
            break;
        } else if (task.timeStart > currentTimeStr) {
            upcomingTask = task;
            break;
        }
    }

    // Render Active Task
    if (activeTask) {
        currentTitle.textContent = activeTask.name;
        currentTimeText.textContent = `${activeTask.timeStart} - ${activeTask.timeEnd}`;
        
        if (activeTask.status === 'finished') {
            currentAction.style.display = 'none';
            currentTitle.innerHTML = `<del>${activeTask.name}</del> ✅`;
        } else {
            currentAction.style.display = 'block';
            document.getElementById('btn-complete-current').onclick = () => toggleTaskCompletion(activeTask.id, true);
        }
    } else {
        currentTitle.textContent = 'No active study task';
        currentTimeText.textContent = 'Take a rest or review finished tasks';
        currentAction.style.display = 'none';
    }

    // Render Next Task
    if (upcomingTask) {
        nextTitle.textContent = upcomingTask.name;
        nextTimeText.textContent = `${upcomingTask.timeStart} - ${upcomingTask.timeEnd}`;
    } else {
        // Try looking at tomorrow's first task
        const tomorrow = new Date(now);
        tomorrow.setDate(tomorrow.getDate() + 1);
        const tomorrowStr = formatDate(tomorrow);
        const tomorrowTasks = STATE.tasks.filter(t => t.date === tomorrowStr);
        if (tomorrowTasks.length > 0) {
            tomorrowTasks.sort((a, b) => a.timeStart.localeCompare(b.timeStart));
            nextTitle.textContent = `[Tomorrow] ${tomorrowTasks[0].name}`;
            nextTimeText.textContent = `${tomorrowTasks[0].timeStart} - ${tomorrowTasks[0].timeEnd}`;
        } else {
            nextTitle.textContent = 'No upcoming tasks';
            nextTimeText.textContent = '-';
        }
    }
}

function renderCalendar() {
    const tbody = document.getElementById('calendar-tbody');
    if (!tbody) return;

    // Group tasks by date, which allows displaying dates as rows
    const tasksByDate = {};
    STATE.tasks.forEach(task => {
        if (!tasksByDate[task.date]) {
            tasksByDate[task.date] = [];
        }
        tasksByDate[task.date].push(task);
    });

    const dates = Object.keys(tasksByDate).sort();
    let html = '';

    // If dates are empty (plan hasn't generated correctly)
    if (dates.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5">No schedule generated yet.</td></tr>';
        return;
    }

    // Iterate through dates. If there are gaps that fall in the exam period, we must display them!
    const startDate = new Date(dates[0] + 'T00:00:00');
    const endDate = new Date(dates[dates.length - 1] + 'T00:00:00');
    
    let renderCursor = new Date(startDate);
    
    while (renderCursor <= endDate) {
        const dateStr = formatDate(renderCursor);
        const fDate = formatDateFriendly(dateStr);
        const dayName = getDayName(dateStr);
        
        if (isExamDay(dateStr)) {
            // Exam Day row
            html += `
                <tr class="calendar-row exam-row">
                    <td>-</td>
                    <td class="calendar-date-cell">${fDate}</td>
                    <td>${dayName}</td>
                    <td class="calendar-exam-label">🎓 EXAM PERIOD - STUDY PLAN PAUSED</td>
                    <td>-</td>
                </tr>
            `;
        } else {
            const dayTasks = tasksByDate[dateStr] || [];
            
            // Calculate day statistics
            const total = dayTasks.length;
            const completed = dayTasks.filter(t => t.status === 'finished').length;
            const dayProgressPct = total > 0 ? Math.round((completed / total) * 100) : 0;
            const studyDayNum = dayTasks[0] ? dayTasks[0].studyDayNum : '';

            const isSpec = isSundayOrHoliday(dateStr);
            const rowClass = isSpec ? 'calendar-row holiday-row' : 'calendar-row';

            let tasksHtml = '';
            dayTasks.forEach(task => {
                const isDone = task.status === 'finished';
                const statusTag = task.status !== 'pending' ? `<span class="task-status-tag ${task.status}">${task.status}</span>` : '';
                tasksHtml += `
                    <div class="calendar-task-item ${task.category}">
                        <div class="task-label-group">
                            <label class="custom-checkbox">
                                <input type="checkbox" ${isDone ? 'checked' : ''} onchange="toggleTaskCompletion('${task.id}', this.checked)">
                                <span class="checkmark"></span>
                            </label>
                            <span class="calendar-task-name" style="${isDone ? 'text-decoration: line-through; opacity: 0.6;' : ''}">${task.name}</span>
                            <span class="calendar-task-time">${task.timeStart}</span>
                        </div>
                        ${statusTag}
                    </div>
                `;
            });

            html += `
                <tr class="${rowClass}">
                    <td class="calendar-day-num">Day ${studyDayNum}</td>
                    <td class="calendar-date-cell">${fDate}</td>
                    <td>${dayName} ${isSpec ? '<span class="schedule-type-badge">Rest routine</span>' : ''}</td>
                    <td class="calendar-tasks-cell">${tasksHtml || 'No tasks'}</td>
                    <td class="calendar-progress-cell">
                        <strong>${dayProgressPct}%</strong>
                        <div class="progress-bar-container" style="width: 60px; height: 6px; margin-top: 0.25rem;">
                            <div class="progress-bar-fill" style="width: ${dayProgressPct}%;"></div>
                        </div>
                    </td>
                </tr>
            `;
        }

        renderCursor.setDate(renderCursor.getDate() + 1);
    }

    tbody.innerHTML = html;
}

function renderPendingList() {
    const list = document.getElementById('pending-list');
    const emptyState = document.getElementById('pending-empty-state');
    const badge = document.getElementById('pending-badge');

    if (!list) return;

    // A task is pending/missed if it has status === 'missed'
    const missedTasks = STATE.tasks.filter(t => t.status === 'missed');
    
    // Update Nav Badge
    if (missedTasks.length > 0) {
        badge.textContent = missedTasks.length;
        badge.style.display = 'inline-block';
        emptyState.style.display = 'none';
        list.style.display = 'grid';
    } else {
        badge.style.display = 'none';
        emptyState.style.display = 'flex';
        list.style.display = 'none';
    }

    let html = '';
    missedTasks.forEach(task => {
        const pendingDays = calculatePendingDays(task);
        
        html += `
            <div class="pending-card">
                <div class="pending-card-header">
                    <div class="pending-card-title">
                        <h3>${task.name}</h3>
                        <p>Originally: ${formatDateFriendly(task.originalDate)} @ ${task.timeStart}</p>
                    </div>
                    <span class="pending-badge-warning">Pending: ${pendingDays}d</span>
                </div>
                <div class="pending-card-actions">
                    <button class="btn btn-primary btn-sm" onclick="practicePendingTask('${task.id}')">Practice Now</button>
                    <button class="btn btn-secondary btn-sm" onclick="reschedulePendingTask('${task.id}')">Reschedule</button>
                    <button class="btn btn-secondary btn-sm" onclick="skipPendingTask('${task.id}')">Skip</button>
                </div>
            </div>
        `;
    });

    list.innerHTML = html;
}

function renderAnalytics(total, completed, missed, rescheduled) {
    // Categories statistics
    const cats = {
        coding: { total: 0, done: 0 },
        gate: { total: 0, done: 0 },
        work: { total: 0, done: 0 }
    };

    STATE.tasks.forEach(t => {
        if (cats[t.category] && t.status !== 'skipped') {
            cats[t.category].total++;
            if (t.status === 'finished') cats[t.category].done++;
        }
    });

    const updateRing = (ringId, pctId, ratioId, catData) => {
        const pct = catData.total > 0 ? Math.round((catData.done / catData.total) * 100) : 0;
        const ring = document.getElementById(ringId);
        
        if (ring) {
            const radius = ring.r.baseVal.value;
            const circumference = 2 * Math.PI * radius;
            const offset = circumference - (pct / 100) * circumference;
            ring.style.strokeDashoffset = offset;
        }

        document.getElementById(pctId).textContent = `${pct}%`;
        document.getElementById(ratioId).textContent = `${catData.done} of ${catData.total} completed`;
    };

    updateRing('ring-coding', 'text-coding-pct', 'text-coding-ratio', cats.coding);
    updateRing('ring-gate', 'text-gate-pct', 'text-gate-ratio', cats.gate);
    updateRing('ring-work', 'text-work-pct', 'text-work-ratio', cats.work);

    // Summary block
    document.getElementById('stat-total-tasks').textContent = total;
    document.getElementById('stat-completed-tasks').textContent = completed;
    document.getElementById('stat-missed-tasks').textContent = missed;
    document.getElementById('stat-rescheduled-tasks').textContent = rescheduled;
    document.getElementById('stat-max-streak').textContent = `${STATE.maxStreak || 0} Days`;
}

// ==========================================
// Initialization & Listeners
// ==========================================
function init() {
    loadState();
    updateNotificationButton();
    checkMissedTasks();
    updateUI();

    // Check missed tasks periodically (every 30s)
    setInterval(() => {
        checkMissedTasks();
        processReminders();
        updateUI();
    }, 30000);

    // Initial triggers check
    processReminders();

    // 1. Navigation Event Listeners
    const tabs = document.querySelectorAll('.nav-tab');
    const panels = document.querySelectorAll('.tab-panel');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const target = tab.dataset.tab;

            tabs.forEach(t => t.classList.remove('active'));
            panels.forEach(p => p.classList.remove('active'));

            tab.classList.add('active');
            document.getElementById(`tab-${target}`).classList.add('active');
        });
    });

    // 2. Start Date Calendar Setting
    const dateInput = document.getElementById('start-date-input');
    if (dateInput) {
        dateInput.addEventListener('change', (e) => {
            const newDate = e.target.value;
            if (newDate) {
                if (confirm('Changing the start date will regenerate all study schedules and erase current histories. Proceed?')) {
                    generateSchedule(newDate);
                    updateUI();
                    showToast('Planner rescheduled successfully.', 'success');
                } else {
                    dateInput.value = STATE.startDate;
                }
            }
        });
    }

    // 3. Theme Toggle Listener
    const themeBtn = document.getElementById('btn-theme-toggle');
    if (themeBtn) {
        themeBtn.addEventListener('click', () => {
            const currentTheme = document.documentElement.getAttribute('data-theme');
            const newTheme = currentTheme === 'light' ? 'dark' : 'light';
            document.documentElement.setAttribute('data-theme', newTheme);
            STATE.theme = newTheme;
            saveState();
        });
    }

    // 4. Request Notifications Permission
    const notifyBtn = document.getElementById('btn-request-notification');
    if (notifyBtn) {
        notifyBtn.addEventListener('click', requestNotificationPermission);
    }

    // 5. Settings reminder triggers toggles
    const bindToggle = (elementId, stateField) => {
        const cb = document.getElementById(elementId);
        if (cb) {
            cb.addEventListener('change', (e) => {
                STATE.reminderSettings[stateField] = e.target.checked;
                saveState();
            });
        }
    };

    bindToggle('reminder-day-before', 'dayBefore');
    bindToggle('reminder-before', 'before');
    bindToggle('reminder-exact', 'exact');
    bindToggle('reminder-overdue', 'overdue');
    bindToggle('setting-sound', 'sound');

    // 6. Reset database
    const resetBtn = document.getElementById('btn-reset-data');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            if (confirm('Are you absolutely sure you want to delete all streaks, completion records, and progress? This cannot be undone.')) {
                resetState();
                updateUI();
                showToast('Database reset successfully.', 'danger');
            }
        });
    }
}

// Service worker registration
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/service-worker.js')
            .then(reg => {
                console.log('ServiceWorker registration successful with scope: ', reg.scope);
            })
            .catch(err => {
                console.error('ServiceWorker registration failed: ', err);
            });
    });
}

// PWA Install Prompt handling
let deferredPrompt;
const installBtn = document.getElementById('btn-install');

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) {
        installBtn.style.display = 'inline-flex';
    }
});

if (installBtn) {
    installBtn.addEventListener('click', () => {
        if (!deferredPrompt) return;
        installBtn.style.display = 'none';
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then((choiceResult) => {
            if (choiceResult.outcome === 'accepted') {
                console.log('User accepted the install prompt');
            } else {
                console.log('User dismissed the install prompt');
                installBtn.style.display = 'inline-flex';
            }
            deferredPrompt = null;
        });
    });
}

window.addEventListener('appinstalled', () => {
    if (installBtn) {
        installBtn.style.display = 'none';
    }
    showToast('🎉 Application installed successfully on your screen!', 'success');
});

// Run Init on Page Load
document.addEventListener('DOMContentLoaded', init);
