  // Smart Road Tracking System - JavaScript with AI Recommendations

  // ===== Shared state key (for camera.html <-> index.html sync) =====
  const SHARED_STATE_KEY = 'smartRoadSharedState';

  // State Management
  const state = {
      sensor1Count: 0,
      sensor2Count: 0,
      ambulanceCount: 0,
      totalCount: 0,
      activityLog: [],
      serialPort: null,
      reader: null,
      writer: null,
      isConnected: false,
      trafficLight: 'GREEN',
      isReading: false,
      trafficHistory: [],
      lastRecommendationUpdate: 0
  };

  // DOM Elements
  const sensor1CountEl = document.getElementById('sensor1-count');
  const sensor2CountEl = document.getElementById('sensor2-count');
  const ambulanceCountEl = document.getElementById('ambulance-count');
  const totalCountEl = document.getElementById('total-count');
  const sensor1TimeEl = document.getElementById('sensor1-time');
  const sensor2TimeEl = document.getElementById('sensor2-time');
  const rfidTimeEl = document.getElementById('rfid-time');
  const trafficLevelEl = document.getElementById('traffic-level');
  const activityFeedEl = document.getElementById('activity-feed');
  const emergencyAlertEl = document.getElementById('emergency-alert');

  // AI Elements
  const trafficPredictionEl = document.getElementById('traffic-prediction');
  const recommendationsListEl = document.getElementById('recommendations-list');
  const confidenceBarEl = document.getElementById('confidence-bar');
  const confidenceValueEl = document.getElementById('confidence-value');
  const peakTimeEl = document.getElementById('peak-time');

  // Buttons
  const btnSensor1 = document.getElementById('btn-sensor1');
  const btnSensor2 = document.getElementById('btn-sensor2');
  const btnAmbulance = document.getElementById('btn-ambulance');
  const btnReset = document.getElementById('btn-reset');
  const btnClearFeed = document.getElementById('btn-clear-feed');

  // Extra navigation buttons (for other pages)
  const btnCamera = document.getElementById('btn-camera');
  const btnRoute = document.getElementById('btn-route');
  const btnTrainModel = document.getElementById('btn-train-model');

  // ===== Shared state helpers (sync with camera.html) =====
  function saveSharedStateToStorage() {
      const shared = {
          sensor1Count: state.sensor1Count,
          sensor2Count: state.sensor2Count,
          ambulanceCount: state.ambulanceCount,
          totalCount: state.totalCount,
          updatedAt: new Date().toISOString()
      };
      try {
          localStorage.setItem(SHARED_STATE_KEY, JSON.stringify(shared));
      } catch (e) {
          console.warn('Failed to save shared state:', e);
      }
  }

  function loadSharedStateFromStorage() {
      const raw = localStorage.getItem(SHARED_STATE_KEY);
      if (!raw) return;

      try {
          const shared = JSON.parse(raw);

          state.sensor1Count = shared.sensor1Count ?? 0;
          state.sensor2Count = shared.sensor2Count ?? 0;
          state.ambulanceCount = shared.ambulanceCount ?? 0;
          state.totalCount = shared.totalCount ?? 0;

          if (sensor1CountEl) sensor1CountEl.textContent = state.sensor1Count;
          if (sensor2CountEl) sensor2CountEl.textContent = state.sensor2Count;
          if (ambulanceCountEl) ambulanceCountEl.textContent = state.ambulanceCount;
          if (totalCountEl) totalCountEl.textContent = state.totalCount;

          updateTrafficLevel();
      } catch (e) {
          console.warn('Failed to parse shared state:', e);
      }
  }

  // Listen for changes from camera.html (other tab/window)
  window.addEventListener('storage', (event) => {
      if (event.key === SHARED_STATE_KEY) {
          loadSharedStateFromStorage();
      }
  });

  // Initialize
  document.addEventListener('DOMContentLoaded', () => {
      // Load any counts that camera.html may have written
      loadSharedStateFromStorage();

      initializeEventListeners();
      updateTrafficLevel();
      addSerialConnectButton();
      startAIEngine();
  });

  // ======================= AI ENGINE =======================

  // Start AI Recommendation Engine
  function startAIEngine() {
      // Update recommendations every 5 seconds
      setInterval(() => {
          updateAIRecommendations();
      }, 5000);

      // Initial update
      setTimeout(() => {
          updateAIRecommendations();
      }, 1000);
  }

  // AI Recommendation Logic
  function updateAIRecommendations() {
      const now = Date.now();

      // Prevent too frequent updates
      if (now - state.lastRecommendationUpdate < 4000) return;
      state.lastRecommendationUpdate = now;

      // Add current traffic to history
      state.trafficHistory.push({
          count: state.totalCount,
          timestamp: now
      });

      // Keep only last 20 data points
      if (state.trafficHistory.length > 20) {
          state.trafficHistory.shift();
      }

      // Calculate AI metrics
      const predictions = generatePredictions();
      const recommendations = generateRecommendations(predictions);

      // Update UI
      updatePredictionDisplay(predictions);
      updateRecommendationsDisplay(recommendations);
      updateAIMetrics(predictions);
  }

  // Generate Traffic Predictions
  function generatePredictions() {
      const currentCount = state.totalCount;
      const trend = calculateTrend();

      let prediction = {
          status: 'stable',
          trend: trend,
          nextPeak: 'N/A',
          confidence: 0
      };

      // Analyze current state
      if (currentCount === 0) {
          prediction.status = 'clear';
          prediction.nextPeak = 'No traffic detected';
          prediction.confidence = 95;
      } else if (currentCount < 10) {
          prediction.status = 'low';
          if (trend > 0) {
              prediction.nextPeak = 'In 10-15 minutes';
              prediction.confidence = 70;
          } else {
              prediction.nextPeak = 'Not expected soon';
              prediction.confidence = 80;
          }
      } else if (currentCount < 20) {
          prediction.status = 'moderate';
          if (trend > 0) {
              prediction.nextPeak = 'In 5-10 minutes';
              prediction.confidence = 75;
          } else {
              prediction.nextPeak = 'Traffic decreasing';
              prediction.confidence = 85;
          }
      } else {
          prediction.status = 'high';
          prediction.nextPeak = 'Currently at peak';
          prediction.confidence = 90;
      }

      return prediction;
  }

  // Calculate Traffic Trend
  function calculateTrend() {
      if (state.trafficHistory.length < 3) return 0;

      const recent = state.trafficHistory.slice(-5);
      let trend = 0;

      for (let i = 1; i < recent.length; i++) {
          trend += recent[i].count - recent[i - 1].count;
      }

      return trend / (recent.length - 1);
  }

  // Generate Recommendations
  function generateRecommendations(predictions) {
      const recommendations = [];
      const currentCount = state.totalCount;
      const trend = predictions.trend;

      // Traffic status recommendations
      if (currentCount === 0) {
          recommendations.push({
              icon: 'fas fa-check-circle',
              text: 'All clear - No traffic detected on the road',
              type: 'success'
          });
          recommendations.push({
              icon: 'fas fa-clock',
              text: 'Optimal time for road maintenance or inspections',
              type: 'info'
          });
      } else if (currentCount < 5) {
          recommendations.push({
              icon: 'fas fa-thumbs-up',
              text: 'Light traffic - Road is operating smoothly',
              type: 'success'
          });
          if (trend > 0.5) {
              recommendations.push({
                  icon: 'fas fa-arrow-up',
                  text: 'Traffic increasing - Monitor closely for next 10 minutes',
                  type: 'warning'
              });
          }
      } else if (currentCount < 10) {
          recommendations.push({
              icon: 'fas fa-info-circle',
              text: 'Moderate traffic - Normal flow conditions',
              type: 'info'
          });
          if (trend > 1) {
              recommendations.push({
                  icon: 'fas fa-exclamation-triangle',
                  text: 'Rapid increase detected - Prepare for congestion',
                  type: 'warning'
              });
          }
      } else if (currentCount < 20) {
          recommendations.push({
              icon: 'fas fa-exclamation-triangle',
              text: 'Heavy traffic - Consider alternative routes for new vehicles',
              type: 'warning'
          });
          recommendations.push({
              icon: 'fas fa-traffic-light',
              text: 'Extend green light duration to improve flow',
              type: 'warning'
          });
          if (trend < -0.5) {
              recommendations.push({
                  icon: 'fas fa-arrow-down',
                  text: 'Traffic decreasing - Situation improving',
                  type: 'success'
              });
          }
      } else {
          recommendations.push({
              icon: 'fas fa-exclamation-circle',
              text: 'CRITICAL: Heavy congestion - Implement traffic control measures',
              type: 'danger'
          });
          recommendations.push({
              icon: 'fas fa-broadcast-tower',
              text: 'Alert nearby traffic management centers',
              type: 'danger'
          });
          recommendations.push({
              icon: 'fas fa-route',
              text: 'Activate alternative route signage immediately',
              type: 'danger'
          });
      }

      // Emergency vehicle recommendations
      if (state.ambulanceCount > 0) {
          recommendations.push({
              icon: 'fas fa-ambulance',
              text: `${state.ambulanceCount} emergency vehicle(s) detected - Maintain clear lanes`,
              type: 'danger'
          });
      }

      // Entry/Exit balance recommendations
      const balance = state.sensor1Count - state.sensor2Count;
      if (balance > 10) {
          recommendations.push({
              icon: 'fas fa-sign-in-alt',
              text: 'High entry rate - More vehicles entering than exiting',
              type: 'warning'
          });
      } else if (balance < -10) {
          recommendations.push({
              icon: 'fas fa-sign-out-alt',
              text: 'High exit rate - Traffic clearing faster than expected',
              type: 'success'
          });
      }

      return recommendations;
  }

  // Update Prediction Display
  function updatePredictionDisplay(predictions) {
      let predictionText = '';

      switch (predictions.status) {
          case 'clear':
              predictionText =
                  '🟢 Road is clear with no traffic detected. Perfect conditions for travel.';
              break;
          case 'low':
              predictionText = `🟢 Low traffic volume (${state.totalCount} vehicles). ${
                  predictions.trend > 0 ? 'Slight increase expected.' : 'Stable conditions.'
              }`;
              break;
          case 'moderate':
              predictionText = `🟡 Moderate traffic (${state.totalCount} vehicles). ${
                  predictions.trend > 0 ? 'Trending upward - monitor closely.' : 'Traffic decreasing.'
              }`;
              break;
          case 'high':
              predictionText = `🔴 Heavy congestion (${state.totalCount} vehicles). Immediate action recommended.`;
              break;
          default:
              predictionText = 'Analyzing traffic patterns...';
      }

      if (trafficPredictionEl) {
          trafficPredictionEl.textContent = predictionText;
      }
  }

  // Update Recommendations Display
  function updateRecommendationsDisplay(recommendations) {
      if (!recommendationsListEl) return;

      recommendationsListEl.innerHTML = '';

      if (recommendations.length === 0) {
          const item = document.createElement('div');
          item.className = 'recommendation-item info';
          item.innerHTML = `
              <i class="fas fa-info-circle"></i>
              <span>No specific recommendations at this time</span>
          `;
          recommendationsListEl.appendChild(item);
          return;
      }

      recommendations.forEach(rec => {
          const item = document.createElement('div');
          item.className = `recommendation-item ${rec.type}`;
          item.innerHTML = `
              <i class="${rec.icon}"></i>
              <span>${rec.text}</span>
          `;
          recommendationsListEl.appendChild(item);
      });
  }

  // Update AI Metrics
  function updateAIMetrics(predictions) {
      if (!confidenceBarEl || !confidenceValueEl || !peakTimeEl) return;

      const confidence = predictions.confidence;
      confidenceBarEl.style.width = confidence + '%';
      confidenceValueEl.textContent = confidence + '%';
      peakTimeEl.textContent = predictions.nextPeak;
  }

  // ======================= ESP32 / SERIAL =======================

  // Add Serial Connect Button to Control Panel
  function addSerialConnectButton() {
      const controlButtons = document.querySelector('.control-buttons');
      if (!controlButtons) return;

      const btnConnect = document.createElement('button');
      btnConnect.className = 'btn btn-serial';
      btnConnect.id = 'btn-connect-esp32';
      btnConnect.innerHTML = '<i class="fas fa-usb"></i> Connect ESP32';

      controlButtons.appendChild(btnConnect);
      btnConnect.addEventListener('click', connectToESP32);
  }

  // Connect to ESP32 via Web Serial API
  async function connectToESP32() {
      const btnConnect = document.getElementById('btn-connect-esp32');

      if (state.isConnected) {
          await disconnectESP32();
          return;
      }

      if (!('serial' in navigator)) {
          alert(
              '⚠️ Web Serial API is not supported!\n\nPlease use:\n• Google Chrome\n• Microsoft Edge\n• Opera\n\nFirefox and Safari are NOT supported.'
          );
          return;
      }

      try {
          state.serialPort = await navigator.serial.requestPort();

          try {
              await state.serialPort.open({
                  baudRate: 115200,
                  dataBits: 8,
                  stopBits: 1,
                  parity: 'none',
                  bufferSize: 4096,
                  flowControl: 'none'
              });
          } catch (openError) {
              if (openError.message.includes('already open')) {
                  console.log('Port already open, attempting to use existing connection');
              } else {
                  throw openError;
              }
          }

          state.isConnected = true;
          btnConnect.innerHTML = '<i class="fas fa-plug"></i> Disconnect ESP32';
          btnConnect.classList.add('connected');

          addActivity('system', '✅ ESP32 connected successfully', 'fas fa-usb');

          readFromESP32();

          setTimeout(async () => {
              await sendToESP32('GET_STATUS\n');
          }, 1000);
      } catch (error) {
          console.error('Error connecting to ESP32:', error);

          let errorMsg = 'Failed to connect to ESP32';

          if (error.name === 'NotFoundError') {
              errorMsg = '❌ No port selected. Please try again and select your ESP32.';
          } else if (error.message.includes('already open')) {
              errorMsg =
                  '⚠️ Port is already in use.\n\n1. Close Arduino Serial Monitor\n2. Close other browser tabs using the port\n3. Unplug and replug ESP32\n4. Try again';
          } else if (error.message.includes('Failed to open')) {
              errorMsg =
                  '⚠️ Cannot open port.\n\nSteps to fix:\n1. CLOSE Arduino IDE Serial Monitor\n2. Unplug ESP32\n3. Wait 5 seconds\n4. Plug in ESP32\n5. Try connecting again';
          }

          alert(errorMsg);
          addActivity('system', '❌ ' + error.message, 'fas fa-exclamation-triangle');
          await disconnectESP32();
      }
  }

  // Disconnect from ESP32
  async function disconnectESP32() {
      const btnConnect = document.getElementById('btn-connect-esp32');

      try {
          state.isReading = false;

          if (state.reader) {
              try {
                  await state.reader.cancel();
              } catch (e) {}
              try {
                  state.reader.releaseLock();
              } catch (e) {}
              state.reader = null;
          }

          if (state.writer) {
              try {
                  state.writer.releaseLock();
              } catch (e) {}
              state.writer = null;
          }

          if (state.serialPort) {
              try {
                  await state.serialPort.close();
              } catch (e) {}
              state.serialPort = null;
          }

          state.isConnected = false;
          if (btnConnect) {
              btnConnect.innerHTML = '<i class="fas fa-usb"></i> Connect ESP32';
              btnConnect.classList.remove('connected');
          }

          addActivity('system', 'ESP32 disconnected', 'fas fa-usb');
      } catch (error) {
          console.error('Error during disconnect:', error);
      }
  }

  // Read data from ESP32
  async function readFromESP32() {
      if (!state.serialPort || !state.serialPort.readable) {
          console.error('Serial port not readable');
          return;
      }

      state.isReading = true;
      let buffer = '';

      try {
          const textDecoder = new TextDecoderStream();
          const readableStreamClosed = state.serialPort.readable.pipeTo(textDecoder.writable);
          state.reader = textDecoder.readable.getReader();

          while (state.isReading) {
              const { value, done } = await state.reader.read();
              if (done) break;

              buffer += value;

              let newlineIndex;
              while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
                  const line = buffer.substring(0, newlineIndex).trim();
                  buffer = buffer.substring(newlineIndex + 1);

                  if (line) {
                      processESP32Data(line);
                  }
              }
          }
      } catch (error) {
          if (error.name === 'NetworkError') {
              console.log('Connection lost');
              addActivity('system', '⚠️ ESP32 connection lost', 'fas fa-unlink');
              await disconnectESP32();
          } else {
              console.error('Error reading from ESP32:', error);
          }
      } finally {
          if (state.reader) {
              try {
                  state.reader.releaseLock();
              } catch (e) {}
          }
      }
  }

  // Process data received from ESP32
  function processESP32Data(data) {
      console.log('ESP32:', data);

      if (data.startsWith('{')) {
          try {
              const status = JSON.parse(data);
              if (status.type === 'STATUS') {
                  updateFromESP32Status(status);
              }
          } catch (error) {
              console.error('Error parsing JSON:', error);
          }
      } else if (data === 'SENSOR1_DETECT') {
          handleESP32Sensor1();
      } else if (data === 'SENSOR2_DETECT') {
          handleESP32Sensor2();
      } else {
          console.log('ESP32 Message:', data);
      }
  }

  // Update dashboard from ESP32 status
  function updateFromESP32Status(status) {
      state.totalCount = status.vehicleCount || 0;
      state.sensor1Count = status.sensor1Count || 0;
      state.sensor2Count = status.sensor2Count || 0;
      state.trafficLight = status.trafficLight || 'GREEN';

      updateCounter(totalCountEl, state.totalCount);
      updateCounter(sensor1CountEl, state.sensor1Count);
      updateCounter(sensor2CountEl, state.sensor2Count);

      updateTrafficLightFromESP32(state.trafficLight);

      // 🔁 sync with camera page
      saveSharedStateToStorage();
  }

  // Handle Sensor 1 detection from ESP32
  function handleESP32Sensor1() {
      updateTimestamp(sensor1TimeEl);
      addActivity(
          'sensor1',
          '🚗 Vehicle detected at Entry Point (ESP32 Sensor 1)',
          'fas fa-car'
      );
      animateCard('.sensor-1');
      playSound('beep');
  }

  // Handle Sensor 2 detection from ESP32
  function handleESP32Sensor2() {
      updateTimestamp(sensor2TimeEl);
      addActivity(
          'sensor2',
          '🚙 Vehicle detected at Exit Point (ESP32 Sensor 2)',
          'fas fa-truck'
      );
      animateCard('.sensor-2');
      playSound('beep');
  }

  // Update traffic light display based on ESP32
  function updateTrafficLightFromESP32(lightColor) {
      let level = 'Low';
      let color = '#10b981';

      if (lightColor === 'RED') {
          level = 'Critical';
          color = '#ef4444';
      } else if (lightColor === 'YELLOW') {
          level = 'High';
          color = '#f59e0b';
      } else {
          level = 'Low';
          color = '#10b981';
      }

      trafficLevelEl.textContent = level + ' (' + lightColor + ')';
      trafficLevelEl.style.background = `${color}22`;
      trafficLevelEl.style.color = color;
  }

  // Send command to ESP32
  async function sendToESP32(command) {
      if (!state.isConnected || !state.serialPort) {
          console.error('ESP32 not connected');
          return;
      }

      if (!state.serialPort.writable) {
          console.error('Port not writable');
          return;
      }

      try {
          const writer = state.serialPort.writable.getWriter();
          const data = new TextEncoder().encode(command);
          await writer.write(data);
          writer.releaseLock();
          console.log('Sent to ESP32:', command.trim());
      } catch (error) {
          console.error('Error sending to ESP32:', error);
          addActivity(
              'system',
              '⚠️ Failed to send command to ESP32',
              'fas fa-exclamation-triangle'
          );
      }
  }

  // ======================= EVENTS & SENSORS =======================

  // Event Listeners
  function initializeEventListeners() {
      if (btnSensor1) btnSensor1.addEventListener('click', () => triggerSensor1());
      if (btnSensor2) btnSensor2.addEventListener('click', () => triggerSensor2());
      if (btnAmbulance)
          btnAmbulance.addEventListener('click', () => triggerAmbulance('RFID'));
      if (btnReset) btnReset.addEventListener('click', () => resetCounters());
      if (btnClearFeed)
          btnClearFeed.addEventListener('click', () => clearActivityFeed());

      // Extra navigation (you can adjust URLs as needed)
      if (btnCamera) {
          btnCamera.addEventListener('click', () => {
              window.location.href = 'camera.html';
          });
      }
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

      const navToggle = document.querySelector('.nav-toggle');
      const navMenu = document.querySelector('.nav-menu');

      if (navToggle && navMenu) {
          navToggle.addEventListener('click', () => {
              navMenu.classList.toggle('active');
          });
      }

      window.addEventListener('beforeunload', async () => {
          if (state.isConnected) {
              await disconnectESP32();
          }
      });
  }

  // Sensor 1 Detection (Manual/Simulation)
  async function triggerSensor1() {
      if (state.isConnected) {
          await sendToESP32('SIMULATE_SENSOR1\n');
      } else {
          state.sensor1Count++;
          state.totalCount++;

          updateCounter(sensor1CountEl, state.sensor1Count);
          updateCounter(totalCountEl, state.totalCount);
          updateTimestamp(sensor1TimeEl);
          updateTrafficLevel();

          addActivity(
              'sensor1',
              'Vehicle detected at Entry Point (Simulated)',
              'fas fa-car'
          );
          animateCard('.sensor-1');
          playSound('beep');

          // 🔁 sync with camera page
          saveSharedStateToStorage();
      }
  }

  // Sensor 2 Detection (Manual/Simulation)
  async function triggerSensor2() {
      if (state.isConnected) {
          await sendToESP32('SIMULATE_SENSOR2\n');
      } else {
          state.sensor2Count++;
          state.totalCount--;
          if (state.totalCount < 0) state.totalCount = 0;

          updateCounter(sensor2CountEl, state.sensor2Count);
          updateCounter(totalCountEl, state.totalCount);
          updateTimestamp(sensor2TimeEl);
          updateTrafficLevel();

          addActivity(
              'sensor2',
              'Vehicle detected at Exit Point (Simulated)',
              'fas fa-truck'
          );
          animateCard('.sensor-2');
          playSound('beep');

          // 🔁 sync with camera page
          saveSharedStateToStorage();
      }
  }

  // RFID / Camera Ambulance Detection
  function triggerAmbulance(source = 'RFID') {
      state.ambulanceCount++;
      state.totalCount++;

      updateCounter(ambulanceCountEl, state.ambulanceCount);
      updateCounter(totalCountEl, state.totalCount);
      updateTimestamp(rfidTimeEl);
      updateTrafficLevel();

      const sourceText = source === 'CAMERA' ? 'Camera (YOLO)' : 'RFID';
      addActivity(
          'ambulance',
          `🚨 EMERGENCY: Ambulance detected via ${sourceText}`,
          'fas fa-ambulance'
      );
      showEmergencyAlert();
      animateCard('.rfid');
      playSound('siren');

      // 🔁 sync with camera page
      saveSharedStateToStorage();
  }

  // ======================= UI HELPERS =======================

  // Update Counter with Animation
  function updateCounter(element, value) {
      if (!element) return;

      element.style.transform = 'scale(1.2)';
      element.style.color = '#ef4444';

      setTimeout(() => {
          element.textContent = value;
          element.style.transform = 'scale(1)';
          element.style.color = '';
      }, 150);
  }

  // Update Timestamp
  function updateTimestamp(element) {
      if (!element) return;

      const now = new Date();
      const timeString = now.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
      });
      element.textContent = timeString;
  }

  // Update Traffic Level (when not connected to ESP32)
  function updateTrafficLevel() {
      if (state.isConnected) return;

      let level = 'Low';
      let color = '#3b82f6';

      if (state.totalCount >= 50) {
          level = 'Critical';
          color = '#ef4444';
      } else if (state.totalCount >= 30) {
          level = 'High';
          color = '#f59e0b';
      } else if (state.totalCount >= 10) {
          level = 'Medium';
          color = '#10b981';
      }

      trafficLevelEl.textContent = level;
      trafficLevelEl.style.background = `${color}22`;
      trafficLevelEl.style.color = color;
  }

  // Add Activity to Feed
  function addActivity(type, message, icon) {
      const activity = {
          type,
          message,
          icon,
          timestamp: new Date()
      };

      state.activityLog.unshift(activity);

      const activityItem = document.createElement('div');
      activityItem.className = `activity-item ${type}`;
      activityItem.innerHTML = `
          <div class="activity-icon">
              <i class="${icon}"></i>
          </div>
          <div class="activity-content">
              <span class="activity-text">${message}</span>
              <span class="activity-time">${getTimeAgo(activity.timestamp)}</span>
          </div>
      `;

      activityFeedEl.insertBefore(activityItem, activityFeedEl.firstChild);

      if (activityFeedEl.children.length > 50) {
          activityFeedEl.removeChild(activityFeedEl.lastChild);
      }
  }

  // Get Time Ago String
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

  // Show Emergency Alert
  function showEmergencyAlert() {
      emergencyAlertEl.classList.add('show');
      setTimeout(() => {
          emergencyAlertEl.classList.remove('show');
      }, 5000);
  }

  // Animate Card
  function animateCard(selector) {
      const card = document.querySelector(selector);
      if (card) {
          card.style.transform = 'scale(1.05)';
          card.style.boxShadow = '0 20px 50px rgba(0, 0, 0, 0.2)';
          setTimeout(() => {
              card.style.transform = '';
              card.style.boxShadow = '';
          }, 300);
      }
  }

  // Play Sound (Simulated)
  function playSound(type) {
      console.log(`Playing ${type} sound`);
  }

  // Reset Counters
  async function resetCounters() {
      if (confirm('Are you sure you want to reset all counters?')) {
          if (state.isConnected) {
              await sendToESP32('RESET\n');
              // ESP32 should send STATUS afterward → updateFromESP32Status() will sync storage
          } else {
              state.sensor1Count = 0;
              state.sensor2Count = 0;
              state.ambulanceCount = 0;
              state.totalCount = 0;

              sensor1CountEl.textContent = '0';
              sensor2CountEl.textContent = '0';
              ambulanceCountEl.textContent = '0';
              totalCountEl.textContent = '0';

              sensor1TimeEl.textContent = '--';
              sensor2TimeEl.textContent = '--';
              rfidTimeEl.textContent = '--';

              updateTrafficLevel();

              // 🔁 sync reset with camera page
              saveSharedStateToStorage();
          }

          addActivity('system', 'System counters reset', 'fas fa-redo');
      }
  }

  // Clear Activity Feed
  function clearActivityFeed() {
      if (confirm('Are you sure you want to clear the activity feed?')) {
          state.activityLog = [];
          activityFeedEl.innerHTML = `
              <div class="activity-item system">
                  <div class="activity-icon">
                      <i class="fas fa-trash"></i>
                  </div>
                  <div class="activity-content">
                      <span class="activity-text">Activity feed cleared</span>
                      <span class="activity-time">Just now</span>
                  </div>
              </div>
          `;
      }
  }

  // Navigation Active State
  const navLinks = document.querySelectorAll('.nav-link');
  navLinks.forEach(link => {
      link.addEventListener('click', function (e) {
          if (this.getAttribute('href').startsWith('#')) {
              e.preventDefault();
              navLinks.forEach(l => l.classList.remove('active'));
              this.classList.add('active');
          }
      });
  });

  // Console messages
  console.log(
      '%c Smart Road Tracking System with AI ',
      'background: #667eea; color: white; font-size: 20px; padding: 10px;'
  );
  console.log(
      '%c AI Recommendations Active ✓ ',
      'background: #8b5cf6; color: white; font-size: 14px; padding: 5px;'
  );

  // Export functions for other pages (e.g., camera.html)
  window.SmartRoad = {
      triggerSensor1,
      triggerSensor2,
      triggerAmbulance,
      resetCounters,
      connectToESP32,
      disconnectESP32,
      sendToESP32,
      getState: () => ({ ...state })
  };
