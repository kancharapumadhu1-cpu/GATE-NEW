from django.shortcuts import render
from django.http import HttpResponse
from django.conf import settings
import os

# Create your views here.
def index(request):
    return render(request, 'planner/index.html')

def service_worker(request):
    path = os.path.join(settings.BASE_DIR, 'planner', 'static', 'js', 'service-worker.js')
    try:
        with open(path, 'r', encoding='utf-8') as f:
            return HttpResponse(f.read(), content_type='application/javascript')
    except FileNotFoundError:
        return HttpResponse("// Service worker file not found", content_type='application/javascript', status=404)

def manifest(request):
    path = os.path.join(settings.BASE_DIR, 'planner', 'static', 'manifest.json')
    try:
        with open(path, 'r', encoding='utf-8') as f:
            return HttpResponse(f.read(), content_type='application/json')
    except FileNotFoundError:
        return HttpResponse('{"error": "Manifest file not found"}', content_type='application/json', status=404)
