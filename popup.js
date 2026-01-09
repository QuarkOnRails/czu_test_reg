// CZU Test Registration - Popup Script

// Czech month names for display
const CZECH_MONTH_NAMES = {
  1: 'leden',
  2: 'únor',
  3: 'březen',
  4: 'duben',
  5: 'květen',
  6: 'červen',
  7: 'červenec',
  8: 'srpen',
  9: 'září',
  10: 'říjen',
  11: 'listopad',
  12: 'prosinec'
};

// State
let currentTests = [];
let currentDates = [];
let selectedTest = null;
let selectedDates = [];

// DOM elements
const scanSection = document.getElementById('scan-section');
const testSection = document.getElementById('test-section');
const dateSection = document.getElementById('date-section');
const startSection = document.getElementById('start-section');
const statusSection = document.getElementById('status-section');

const scanBtn = document.getElementById('scan-btn');
const scanError = document.getElementById('scan-error');
const testSelect = document.getElementById('test-select');
const loadCalendarBtn = document.getElementById('load-calendar-btn');
const datePicker = document.getElementById('date-picker');
const selectedSummary = document.getElementById('selected-summary');
const startBtn = document.getElementById('start-btn');
const statusInfo = document.getElementById('status-info');
const stopBtn = document.getElementById('stop-btn');

// Send message to content script
async function sendToContentScript(message) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab || !tab.url || !tab.url.includes('moodle.czu.cz')) {
    throw new Error('Please navigate to moodle.czu.cz first');
  }

  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tab.id, message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response);
      }
    });
  });
}

// Get state from background
async function getState() {
  return chrome.runtime.sendMessage({ action: 'getState' });
}

// Show error message
function showError(message) {
  scanError.textContent = message;
  scanError.classList.remove('hidden');
}

// Hide error message
function hideError() {
  scanError.classList.add('hidden');
}

// Show a specific section, hide others
function showSection(sectionToShow) {
  [scanSection, testSection, dateSection, startSection, statusSection].forEach(section => {
    if (section === sectionToShow) {
      section.classList.remove('hidden');
    }
  });
}

// Scan for tests
async function scanTests() {
  hideError();
  scanBtn.disabled = true;
  scanBtn.textContent = 'Scanning...';

  try {
    const response = await sendToContentScript({ action: 'scanTests' });

    if (!response || !response.tests || response.tests.length === 0) {
      showError('No tests found on this page. Make sure you are on the correct page.');
      return;
    }

    currentTests = response.tests;

    // Populate test select
    testSelect.innerHTML = '<option value="">-- Select a test --</option>';
    currentTests.forEach((test, index) => {
      const option = document.createElement('option');
      option.value = index;
      option.textContent = test.name;
      testSelect.appendChild(option);
    });

    showSection(testSection);
  } catch (error) {
    showError(error.message);
  } finally {
    scanBtn.disabled = false;
    scanBtn.textContent = 'Scan Tests';
  }
}

// Load calendar for selected test
async function loadCalendar() {
  const selectedIndex = testSelect.value;

  if (selectedIndex === '') {
    return;
  }

  selectedTest = currentTests[parseInt(selectedIndex)];
  loadCalendarBtn.disabled = true;
  loadCalendarBtn.textContent = 'Loading...';

  try {
    const response = await sendToContentScript({
      action: 'scanCalendar',
      dataTarget: selectedTest.dataTarget
    });

    if (!response || !response.dates || response.dates.length === 0) {
      showError('No dates found in the calendar for this test.');
      return;
    }

    currentDates = response.dates;
    renderDatePicker();
    showSection(dateSection);
    showSection(startSection);
  } catch (error) {
    showError(error.message);
  } finally {
    loadCalendarBtn.disabled = false;
    loadCalendarBtn.textContent = 'Load Calendar';
  }
}

// Render date picker
function renderDatePicker() {
  datePicker.innerHTML = '';

  // Group dates by month/year
  const grouped = {};
  currentDates.forEach(date => {
    const key = `${date.year}-${date.month}`;
    if (!grouped[key]) {
      grouped[key] = {
        year: date.year,
        month: date.month,
        monthName: date.monthName || CZECH_MONTH_NAMES[date.month],
        dates: []
      };
    }
    grouped[key].dates.push(date);
  });

  // Sort groups by year and month
  const sortedGroups = Object.values(grouped).sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    return a.month - b.month;
  });

  // Render each group
  sortedGroups.forEach(group => {
    const groupDiv = document.createElement('div');
    groupDiv.className = 'month-group';

    const title = document.createElement('div');
    title.className = 'month-title';
    title.textContent = `${group.monthName} ${group.year}`;
    groupDiv.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'dates-grid';

    // Sort dates within group
    group.dates.sort((a, b) => a.day - b.day);

    group.dates.forEach(date => {
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'date-checkbox';
      checkbox.id = `date-${date.year}-${date.month}-${date.day}`;
      checkbox.dataset.day = date.day;
      checkbox.dataset.month = date.month;
      checkbox.dataset.year = date.year;
      checkbox.addEventListener('change', updateSelectedDates);

      const label = document.createElement('label');
      // Add 'available' class if the date is currently available
      label.className = date.isAvailable ? 'date-label available' : 'date-label';
      label.htmlFor = checkbox.id;
      label.textContent = date.day;

      grid.appendChild(checkbox);
      grid.appendChild(label);
    });

    groupDiv.appendChild(grid);
    datePicker.appendChild(groupDiv);
  });

  updateSelectedDates();
}

// Update selected dates
function updateSelectedDates() {
  selectedDates = [];
  const checkboxes = datePicker.querySelectorAll('.date-checkbox:checked');

  checkboxes.forEach(cb => {
    selectedDates.push({
      day: parseInt(cb.dataset.day),
      month: parseInt(cb.dataset.month),
      year: parseInt(cb.dataset.year)
    });
  });

  // Update summary
  if (selectedDates.length === 0) {
    selectedSummary.textContent = 'No dates selected';
    startBtn.disabled = true;
  } else {
    const dateStrings = selectedDates.map(d => `${d.day}.${d.month}.${d.year}`);
    selectedSummary.textContent = `Selected: ${dateStrings.join(', ')}`;
    startBtn.disabled = false;
  }
}

// Start monitoring
async function startMonitoring() {
  if (!selectedTest || selectedDates.length === 0) {
    return;
  }

  startBtn.disabled = true;
  startBtn.textContent = 'Starting...';

  try {
    await sendToContentScript({
      action: 'startMonitoring',
      test: selectedTest,
      dates: selectedDates
    });

    // Show status section
    scanSection.classList.add('hidden');
    testSection.classList.add('hidden');
    dateSection.classList.add('hidden');
    startSection.classList.add('hidden');
    showSection(statusSection);

    statusInfo.textContent = `Monitoring: ${selectedTest.name}`;
  } catch (error) {
    showError(error.message);
  } finally {
    startBtn.disabled = false;
    startBtn.textContent = 'Start Monitoring';
  }
}

// Stop monitoring
async function stopMonitoring() {
  stopBtn.disabled = true;
  stopBtn.textContent = 'Stopping...';

  try {
    await sendToContentScript({ action: 'stopMonitoring' });

    // Reset UI
    statusSection.classList.add('hidden');
    scanSection.classList.remove('hidden');
  } catch (error) {
    showError(error.message);
  } finally {
    stopBtn.disabled = false;
    stopBtn.textContent = 'Stop';
  }
}

// Check current state on popup open
async function checkCurrentState() {
  try {
    const state = await getState();

    if (state.isMonitoring) {
      // Show monitoring status
      scanSection.classList.add('hidden');
      showSection(statusSection);

      if (state.selectedTest) {
        statusInfo.textContent = `Monitoring: ${state.selectedTest.name}`;
      }
    }
  } catch (error) {
    // Ignore errors on initial state check
  }
}

// Event listeners
scanBtn.addEventListener('click', scanTests);
loadCalendarBtn.addEventListener('click', loadCalendar);
startBtn.addEventListener('click', startMonitoring);
stopBtn.addEventListener('click', stopMonitoring);

// Initialize
checkCurrentState();
