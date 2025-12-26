// Smart Road Camera Detection System (YOLO only + FIXED sync with main dashboard)

const SHARED_STATE_KEY = 'smartRoadSharedState';

// Detection tuning (front-end)
// Keep counting ONLY ambulances, but draw BOTH cars + ambulances.
const AMBULANCE_CONF_THRESHOLD = 0.85; // counting/alerts threshold (ambulance only)
const DRAW_CONF_THRESHOLD = 0.30;      // visual-only threshold (draw both classes)

const state = {
    cameraActive: false,
    detectionActive: false,
    vehicleCount: 0,          // shows global totalCount from dashboard
    ambulanceCount: 0,
    currentStream: null,
    currentCamera: 'user',
    detectionLog: [],
    fps: 0,
    lastFrameTime: 0,
    autoSend: true,
    lastAmbulanceDetection: 0,
    yoloServerUrl: 'http://localhost:5000',
    isProcessing: false,
    ambulanceVisiblePrev: false   // to avoid per-frame spam
};

// DOM Elements
const videoElement = document.getElementById('videoElement');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const detectionOverlay = document.getElementById('detectionOverlay');
const loadingIndicator = document.getElementById('loadingIndicator');

// Controls
const btnStartCamera = document.getElementById('btnStartCamera');
const btnStopCamera = document.getElementById('btnStopCamera');
const btnSwitchCamera = document.getElementById('btnSwitchCamera');
const btnCapture = document.getElementById('btnCapture');
const btnClearLog = document.getElementById('btnClearLog');
const btnCloseModal = document.getElementById('btnCloseModal');
const autoSendToggle = document.getElementById('autoSendToggle');
const btnResetCamera = document.getElementById('btnResetCamera');

// Display Elements
const cameraStatus = document.getElementById('cameraStatus');
const vehicleCountEl = document.getElementById('vehicleCount');
const ambulanceCountEl = document.getElementById('ambulanceCount');
const detectionRateEl = document.getElementById('detectionRate');
const modelStatusEl = document.getElementById('modelStatus');
const modelNameEl = document.getElementById('modelName');
const fpsCounterEl = document.getElementById('fpsCounter');
const logContent = document.getElementById('logContent');
const alertBox = document.getElementById('alertBox');
const alertMessage = document.getElementById('alertMessage');
const emergencyModal = document.getElementById('emergencyModal');

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    console.log('🎥 Camera Page Initializing...');
    initializeEventListeners();
    loadSharedStateFromDashboard();   // start with main page counts
    listenForStorageChanges();
    await checkYoloServer();
});

// Load counts from shared localStorage
function loadSharedStateFromDashboard() {
    const raw = localStorage.getItem(SHARED_STATE_KEY);
    console.log('📖 Camera loading shared state:', raw);

    if (!raw) {
        // Initialize with zeros if no state exists
        const initialState = {
            sensor1Count: 0,
            sensor2Count: 0,
            ambulanceCount: 0,
            totalCount: 0,
            updatedAt: new Date().toISOString(),
            updatedBy: 'camera'
        };
        localStorage.setItem(SHARED_STATE_KEY, JSON.stringify(initialState));
        return;
    }

    try {
        const shared = JSON.parse(raw);

        state.ambulanceCount = shared.ambulanceCount || 0;
        state.vehicleCount   = shared.totalCount || 0; // ✅ show global total traffic

        ambulanceCountEl.textContent = state.ambulanceCount;
        vehicleCountEl.textContent   = state.vehicleCount;
        detectionRateEl.textContent  = '0%';

        console.log('✅ Camera loaded state:', shared);
    } catch (e) {
        console.warn('Camera: failed to parse shared state:', e);
    }
}

// Listen for storage changes (from dashboard or other tabs)
function listenForStorageChanges() {
    window.addEventListener('storage', (e) => {
        if (e.key === SHARED_STATE_KEY && e.newValue) {
            console.log('🔔 Camera: Storage changed:', e.newValue);
            try {
                const shared = JSON.parse(e.newValue);

                const newAmbulance = shared.ambulanceCount ?? 0;
                const newTotal     = shared.totalCount ?? 0;

                // Only update if changed
                if (newAmbulance !== state.ambulanceCount || newTotal !== state.vehicleCount) {
                    state.ambulanceCount = newAmbulance;
                    state.vehicleCount   = newTotal;

                    ambulanceCountEl.textContent = state.ambulanceCount;
                    vehicleCountEl.textContent   = state.vehicleCount;

                    console.log('✅ Camera synced from storage event');
                }
            } catch (e) {
                console.warn('Error parsing storage event:', e);
            }
        }
    });
}

// Save updated counts back to localStorage (camera only updates ambulance; keeps sensor counts)
function syncToDashboardState() {
    const raw = localStorage.getItem(SHARED_STATE_KEY);
    let shared = {
        sensor1Count: 0,
        sensor2Count: 0,
        ambulanceCount: 0,
        totalCount: 0
    };

    if (raw) {
        try {
            shared = JSON.parse(raw);
        } catch (e) {
            console.warn('Camera: cannot parse shared state, resetting.', e);
        }
    }

    // Update only ambulance count, keep existing sensor counts from main dashboard
    shared.ambulanceCount = state.ambulanceCount;

    // Recalculate global total to include sensors + ambulances
    const s1  = shared.sensor1Count ?? 0;
    const s2  = shared.sensor2Count ?? 0;
    const amb = shared.ambulanceCount ?? 0;

    shared.totalCount = s1 + s2 + amb;

    shared.updatedAt = new Date().toISOString();
    shared.updatedBy = 'camera';

    localStorage.setItem(SHARED_STATE_KEY, JSON.stringify(shared));
    console.log('💾 Camera saved state:', shared);
}

// Reset all counters from camera page (and sync with main)
function resetCameraCounters() {
    console.log('🔄 Resetting camera + dashboard counters');

    state.ambulanceCount = 0;
    state.vehicleCount   = 0;

    ambulanceCountEl.textContent = '0';
    vehicleCountEl.textContent   = '0';
    detectionRateEl.textContent  = '0%';

    // reset in shared state too
    const shared = {
        sensor1Count: 0,
        sensor2Count: 0,
        ambulanceCount: 0,
        totalCount: 0,
        updatedAt: new Date().toISOString(),
        updatedBy: 'camera'
    };
    localStorage.setItem(SHARED_STATE_KEY, JSON.stringify(shared));

    // If main dashboard is open, reset it as well
    if (window.opener && window.opener.SmartRoad &&
        typeof window.opener.SmartRoad.resetCounters === 'function') {
        window.opener.SmartRoad.resetCounters();
    }

    addLog('system', 'Camera counters reset (synced with dashboard)', 'fas fa-redo');
    showAlert('Camera + dashboard counters reset', 'info');
}

// Event Listeners
function initializeEventListeners() {
    btnStartCamera.addEventListener('click', startCamera);
    btnStopCamera.addEventListener('click', stopCamera);
    btnSwitchCamera.addEventListener('click', switchCamera);
    btnCapture.addEventListener('click', captureFrame);
    btnClearLog.addEventListener('click', clearLog);
    btnCloseModal.addEventListener('click', closeEmergencyModal);

    autoSendToggle.addEventListener('change', (e) => {
        state.autoSend = e.target.checked;
        addLog('system', `Auto-send ${state.autoSend ? 'enabled' : 'disabled'}`);
    });

    if (btnResetCamera) {
        btnResetCamera.addEventListener('click', () => {
            if (confirm('Reset camera + dashboard counters?')) {
                resetCameraCounters();
            }
        });
    }

    const btnRoute = document.getElementById('btn-route');
    const btnTrainModel = document.getElementById('btn-train-model');
    const btnCamera = document.getElementById('btn-camera');

    if (btnRoute) {
        btnRoute.addEventListener('click', () => {
            window.location.href = 'pathfinding.html';
        });
    }

    if (btnTrainModel) {
        btnTrainModel.addEventListener('click', () => {
            window.location.href = 'train-model.html';
        });
    }

    if (btnCamera) {
        btnCamera.addEventListener('click', () => {
            window.location.href = 'camera.html';
        });
    }
}

// Check YOLO server health
async function checkYoloServer() {
    modelNameEl.textContent = 'YOLOv8 Ambulance Detector';
    modelStatusEl.textContent = 'Checking YOLO server...';

    try {
        const res = await fetch(`${state.yoloServerUrl}/health`);
        if (!res.ok) throw new Error('Health check failed');

        const data = await res.json();
        if (data && data.status === 'ok') {
            modelStatusEl.textContent = 'YOLO Server ✓';
            showAlert('YOLO model ready', 'success');
            loadingIndicator.style.display = 'none';
            addLog('system', 'YOLO server is online');
        } else {
            throw new Error('Invalid health response');
        }
    } catch (err) {
        console.error('YOLO server health check failed:', err);
        modelStatusEl.textContent = 'Server offline ✗';
        showAlert('YOLO server not reachable. Start inference_server.py', 'danger');
        addLog('system', 'YOLO server offline. Start backend before using camera.');
    }
}

// Start Camera
async function startCamera() {
    try {
        const constraints = {
            video: {
                facingMode: state.currentCamera,
                width: { ideal: 1280 },
                height: { ideal: 720 }
            }
        };

        state.currentStream = await navigator.mediaDevices.getUserMedia(constraints);
        videoElement.srcObject = state.currentStream;

        videoElement.onloadedmetadata = () => {
            canvas.width = videoElement.videoWidth;
            canvas.height = videoElement.videoHeight;

            state.cameraActive = true;
            state.detectionActive = true;
            updateCameraStatus(true);
            updateButtons(true);
            loadingIndicator.style.display = 'none';

            addLog('system', 'Camera started successfully');
            showAlert('Camera active - YOLO detection started', 'success');

            detectObjects();
        };
    } catch (error) {
        console.error('Error accessing camera:', error);
        showAlert('Failed to access camera. Please check permissions.', 'danger');
        addLog('system', 'Camera access denied or unavailable');
    }
}

// Stop Camera
function stopCamera() {
    if (state.currentStream) {
        state.currentStream.getTracks().forEach(track => track.stop());
        videoElement.srcObject = null;
        state.currentStream = null;
    }

    state.cameraActive = false;
    state.detectionActive = false;
    state.ambulanceVisiblePrev = false; // reset
    updateCameraStatus(false);
    updateButtons(false);
    clearDetectionOverlay();

    addLog('system', 'Camera stopped');
    showAlert('Camera stopped', 'info');
}

// Switch Camera
async function switchCamera() {
    state.currentCamera = state.currentCamera === 'user' ? 'environment' : 'user';
    stopCamera();
    await new Promise(resolve => setTimeout(resolve, 500));
    startCamera();
}

// Capture Frame
function captureFrame() {
    if (!state.cameraActive) return;

    canvas.width = videoElement.videoWidth;
    canvas.height = videoElement.videoHeight;
    ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
    const imageData = canvas.toDataURL('image/png');

    const link = document.createElement('a');
    link.download = `capture_${Date.now()}.png`;
    link.href = imageData;
    link.click();

    addLog('system', 'Frame captured successfully');
    showAlert('Frame captured', 'success');
}

// Main Detection Loop
async function detectObjects() {
    if (!state.detectionActive || !state.cameraActive) return;

    const currentTime = performance.now();
    if (state.lastFrameTime > 0) {
        state.fps = Math.round(1000 / (currentTime - state.lastFrameTime));
        fpsCounterEl.textContent = state.fps;
    }
    state.lastFrameTime = currentTime;

    try {
        await detectWithYolo();
    } catch (error) {
        console.error('Detection error:', error);
    }

    const delay = 250;
    setTimeout(() => requestAnimationFrame(detectObjects), delay);
}

// YOLO detection via backend server
async function detectWithYolo() {
    if (!state.cameraActive || state.isProcessing) return;

    state.isProcessing = true;

    try {
        canvas.width = videoElement.videoWidth;
        canvas.height = videoElement.videoHeight;
        ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);

        const imageData = canvas.toDataURL('image/jpeg', 0.8);

        const response = await fetch(`${state.yoloServerUrl}/detect`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image: imageData })
        });

        if (!response.ok) {
            throw new Error('YOLO server error');
        }

        const result = await response.json();
        clearDetectionOverlay();

        let maxConf = 0;
        let hasAmbulanceThisFrame = false;
        let maxAmbulanceConf = 0;

        if (result.success && Array.isArray(result.detections)) {
            result.detections.forEach(det => {
                const cls = det.class;          // 'ambulance' or 'car'
                const conf = det.confidence;    // 0–1
                const bbox = det.bbox;          // [x1,y1,x2,y2]

                maxConf = Math.max(maxConf, conf);

                // ✅ DRAW BOTH classes (visual only)
                if (conf >= DRAW_CONF_THRESHOLD) {
                    drawYoloBoundingBox(bbox, cls, conf);
                }

                // ✅ COUNT / ALERT only for ambulances
                if (cls === 'ambulance' && conf >= AMBULANCE_CONF_THRESHOLD) {
                    hasAmbulanceThisFrame = true;
                    maxAmbulanceConf = Math.max(maxAmbulanceConf, conf);
                }
            });
        }

        // Edge-detection: only trigger when ambulance appears (false -> true)
        if (hasAmbulanceThisFrame && !state.ambulanceVisiblePrev) {
            const confPercent = (maxAmbulanceConf || AMBULANCE_CONF_THRESHOLD) * 100;
            handleAmbulanceDetection('ambulance', confPercent);
            createFullScreenDetection('AMBULANCE', confPercent);
        }

        state.ambulanceVisiblePrev = hasAmbulanceThisFrame;

        detectionRateEl.textContent = Math.round(maxConf * 100) + '%';
    } catch (error) {
        console.error('YOLO detection error:', error);
        showAlert('YOLO detection failed. Check server.', 'warning');
    } finally {
        state.isProcessing = false;
    }
}

// Draw YOLO bounding box (draw BOTH cars and ambulances)
function drawYoloBoundingBox(bbox, className, confidence) {
    const [x1, y1, x2, y2] = bbox;

    const videoRect = videoElement.getBoundingClientRect();
    const scaleX = videoRect.width / videoElement.videoWidth;
    const scaleY = videoRect.height / videoElement.videoHeight;

    const isAmbulance = className === 'ambulance';
    const color = isAmbulance ? '#ef4444' : '#22c55e'; // red for ambulance, green for car

    const box = document.createElement('div');
    box.style.cssText = `
        position: absolute;
        left: ${x1 * scaleX}px;
        top: ${y1 * scaleY}px;
        width: ${(x2 - x1) * scaleX}px;
        height: ${(y2 - y1) * scaleY}px;
        border: 3px solid ${color};
        border-radius: 8px;
        box-shadow: 0 0 15px ${color};
        pointer-events: none;
        z-index: 5;
    `;

    const label = document.createElement('div');
    label.style.cssText = `
        position: absolute;
        top: -30px;
        left: 0;
        background: ${color};
        color: white;
        padding: 4px 12px;
        border-radius: 4px;
        font-size: 14px;
        font-weight: bold;
        white-space: nowrap;
    `;

    label.textContent = `${isAmbulance ? '🚑 AMBULANCE' : '🚗 CAR'} ${Math.round(confidence * 100)}%`;

    box.appendChild(label);
    detectionOverlay.appendChild(box);
}

// Full-screen detection indicator (ambulance only)
function createFullScreenDetection(className, confidence) {
    const indicator = document.createElement('div');
    indicator.style.cssText = `
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: rgba(239, 68, 68, 0.9);
        color: white;
        padding: 2rem 3rem;
        border-radius: 20px;
        font-size: 2rem;
        font-weight: bold;
        text-align: center;
        z-index: 10;
        box-shadow: 0 10px 40px rgba(0,0,0,0.5);
        border: 4px solid white;
    `;
    indicator.innerHTML = `
        <div style="font-size: 3rem; margin-bottom: 1rem;">🚑</div>
        <div>AMBULANCE DETECTED</div>
        <div style="font-size: 1.2rem; margin-top: 0.5rem;">${Math.round(confidence)}% Confidence</div>
    `;

    detectionOverlay.appendChild(indicator);

    setTimeout(() => {
        if (indicator.parentNode) {
            indicator.parentNode.removeChild(indicator);
        }
    }, 2000);
}

// Handle Ambulance Detection (COUNT ONLY AMBULANCE)
function handleAmbulanceDetection(className, confidence) {
    const now = Date.now();

    // Extra safeguard: 5s cooldown
    if (state.lastAmbulanceDetection && now - state.lastAmbulanceDetection < 5000) {
        console.log('⏳ Cooldown active, skipping detection');
        return;
    }

    state.lastAmbulanceDetection = now;

    console.log('🚨 AMBULANCE DETECTED! Updating counters...');

    // Local UI counts (camera view)
    state.ambulanceCount++;
    state.vehicleCount++; // global total includes ambulances (as your existing logic)

    updateCounter(ambulanceCountEl, state.ambulanceCount);
    updateCounter(vehicleCountEl, state.vehicleCount);

    addLog(
        'ambulance',
        `🚨 EMERGENCY: Ambulance detected (${Math.round(confidence)}% confidence)`,
        'fas fa-ambulance'
    );
    showAlert('EMERGENCY VEHICLE DETECTED!', 'danger');
    showEmergencyModal();

    // Sync counts back to main dashboard via localStorage
    syncToDashboardState();

    console.log('✅ Ambulance detection complete. Count:', state.ambulanceCount);
}

// Clear Detection Overlay
function clearDetectionOverlay() {
    detectionOverlay.innerHTML = '';
}

// Update Camera Status
function updateCameraStatus(active) {
    if (active) {
        cameraStatus.textContent = 'Camera Active';
        cameraStatus.className = 'camera-status active';
    } else {
        cameraStatus.textContent = 'Camera Inactive';
        cameraStatus.className = 'camera-status inactive';
    }
}

// Update Buttons State
function updateButtons(cameraActive) {
    btnStartCamera.disabled = cameraActive;
    btnStopCamera.disabled = !cameraActive;
    btnSwitchCamera.disabled = !cameraActive;
    btnCapture.disabled = !cameraActive;
}

// Update Counter with Animation
function updateCounter(element, value) {
    element.style.transform = 'scale(1.2)';
    setTimeout(() => {
        element.textContent = value;
        element.style.transform = 'scale(1)';
    }, 150);
}

// Show Alert
function showAlert(message, type = 'info') {
    alertBox.style.display = 'block';
    alertMessage.textContent = message;

    alertBox.className = 'alert-box';
    if (type === 'danger') {
        alertBox.classList.add('danger');
    }

    setTimeout(() => {
        if (type !== 'danger') {
            alertBox.style.display = 'none';
        }
    }, 3000);
}

// Show Emergency Modal
function showEmergencyModal() {
    emergencyModal.classList.add('show');
    setTimeout(() => {
        closeEmergencyModal();
    }, 5000);
}

// Close Emergency Modal
function closeEmergencyModal() {
    emergencyModal.classList.remove('show');
}

// Add Log Entry
function addLog(type, message, iconOverride) {
    const logEntry = {
        type,
        message,
        timestamp: new Date()
    };

    state.detectionLog.unshift(logEntry);

    const logItem = document.createElement('div');
    logItem.className = `log-item ${type}`;

    let icon = 'fa-info-circle';
    if (type === 'vehicle') icon = 'fa-car';
    if (type === 'ambulance') icon = 'fa-ambulance';
    if (type === 'system') icon = 'fa-cog';
    if (iconOverride) icon = iconOverride.replace('fas ', '');

    logItem.innerHTML = `
        <div class="log-icon">
            <i class="fas ${icon}"></i>
        </div>
        <div class="log-details">
            <span class="log-text">${message}</span>
            <span class="log-time">${getTimeAgo(logEntry.timestamp)}</span>
        </div>
    `;

    logContent.insertBefore(logItem, logContent.firstChild);

    if (logContent.children.length > 50) {
        logContent.removeChild(logContent.lastChild);
    }
}

function getTimeAgo(timestamp) {
    const seconds = Math.floor((new Date() - timestamp) / 1000);

    if (seconds < 10) return 'Just now';
    if (seconds < 60) return `${seconds} seconds ago`;

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;

    const days = Math.floor(hours / 24);
    return `${days} day${days > 1 ? 's' : ''} ago`;
}

function clearLog() {
    if (confirm('Are you sure you want to clear the detection log?')) {
        state.detectionLog = [];
        logContent.innerHTML = `
            <div class="log-item system">
                <div class="log-icon">
                    <i class="fas fa-trash"></i>
                </div>
                <div class="log-details">
                    <span class="log-text">Detection log cleared</span>
                    <span class="log-time">Just now</span>
                </div>
            </div>
        `;
    }
}

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (state.currentStream) {
        state.currentStream.getTracks().forEach(track => track.stop());
    }
});

console.log('%c Smart Road Camera Detection (YOLO only) ', 'background: #667eea; color: white; font-size: 20px; padding: 10px;');
console.log('%c Using backend YOLOv8 ambulance model ', 'background: #10b981; color: white; font-size: 14px; padding: 5px;');
console.log('%c Counter Sync Active ✓ ', 'background: #f59e0b; color: white; font-size: 14px; padding: 5px;');
console.log('Camera detection system initialized.');

window.CameraDetection = {
    startCamera,
    stopCamera,
    resetCameraCounters,
    getState: () => ({ ...state })
};
