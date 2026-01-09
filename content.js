// CZU Test Registration - Content Script

// Czech month name mapping
const CZECH_MONTHS = {
  'leden': 1,
  'únor': 2,
  'březen': 3,
  'duben': 4,
  'květen': 5,
  'červen': 6,
  'červenec': 7,
  'srpen': 8,
  'září': 9,
  'říjen': 10,
  'listopad': 11,
  'prosinec': 12
};

// Utility: Wait for specified milliseconds
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Utility: Generate random integer between min and max (inclusive)
function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Find all test buttons and map them to test names
function findAllTests() {
  const tests = [];
  const buttons = document.querySelectorAll('span.btn.btn-primary[data-target^="#test"]');

  buttons.forEach((button, index) => {
    const dataTarget = button.getAttribute('data-target');

    // Find the preceding H element (test name)
    let nameElement = null;
    let prevElement = button.previousElementSibling;

    // Walk backwards through siblings to find H element
    while (prevElement) {
      if (prevElement.tagName && prevElement.tagName.match(/^H[1-6]$/)) {
        nameElement = prevElement;
        break;
      }
      prevElement = prevElement.previousElementSibling;
    }

    // If not found in siblings, try parent's previous siblings
    if (!nameElement) {
      let parent = button.parentElement;
      while (parent) {
        prevElement = parent.previousElementSibling;
        while (prevElement) {
          if (prevElement.tagName && prevElement.tagName.match(/^H[1-6]$/)) {
            nameElement = prevElement;
            break;
          }
          // Also check if the element contains an H tag
          const hTag = prevElement.querySelector('h1, h2, h3, h4, h5, h6');
          if (hTag) {
            nameElement = hTag;
            break;
          }
          prevElement = prevElement.previousElementSibling;
        }
        if (nameElement) break;
        parent = parent.parentElement;
      }
    }

    const testName = nameElement ? nameElement.textContent.trim() : `Test ${index + 1}`;

    tests.push({
      name: testName,
      dataTarget: dataTarget,
      buttonIndex: index
    });
  });

  return tests;
}

// Click a test button to expand calendar and wait for it to be visible
async function clickTestButton(dataTarget) {
  const button = document.querySelector(`span.btn.btn-primary[data-target="${dataTarget}"]`);
  if (!button) {
    console.log('CZU Extension: Button not found for', dataTarget);
    return false;
  }

  const targetId = dataTarget.replace('#', '');
  const calendarContainer = document.getElementById(targetId);

  // Check if calendar is already expanded
  const isExpanded = button.getAttribute('aria-expanded') === 'true';

  if (!isExpanded) {
    console.log('CZU Extension: Clicking button to expand calendar...');
    button.click();

    // Wait for Bootstrap collapse animation and content to load
    // Try multiple times to ensure calendar is visible
    for (let i = 0; i < 10; i++) {
      await sleep(200);

      if (calendarContainer) {
        // Check if container has content and is visible
        const tables = calendarContainer.querySelectorAll('table');
        const isVisible = calendarContainer.offsetHeight > 0;

        if (tables.length > 0 && isVisible) {
          console.log('CZU Extension: Calendar expanded successfully');
          return true;
        }
      }
    }

    console.log('CZU Extension: Calendar may not have expanded properly');
  } else {
    console.log('CZU Extension: Calendar already expanded');
  }

  return true;
}

// Parse month and year from H4 text (e.g., "leden 2026")
function parseMonthYear(text) {
  const normalized = text.toLowerCase().trim();
  for (const [monthName, monthNum] of Object.entries(CZECH_MONTHS)) {
    if (normalized.includes(monthName)) {
      const yearMatch = normalized.match(/(\d{4})/);
      if (yearMatch) {
        return { month: monthNum, year: parseInt(yearMatch[1]), monthName: monthName };
      }
    }
  }
  return null;
}

// Helper: Find month/year info from H4 element before a table
function findMonthYearForTable(table, calendarContainer) {
  let monthYearInfo = null;
  let prevElement = table.previousElementSibling;

  while (prevElement) {
    if (prevElement.tagName === 'H4') {
      monthYearInfo = parseMonthYear(prevElement.textContent);
      break;
    }
    prevElement = prevElement.previousElementSibling;
  }

  if (!monthYearInfo) {
    // Try to find H4 in parent's previous siblings
    let parent = table.parentElement;
    while (parent && parent !== calendarContainer) {
      prevElement = parent.previousElementSibling;
      while (prevElement) {
        if (prevElement.tagName === 'H4') {
          monthYearInfo = parseMonthYear(prevElement.textContent);
          break;
        }
        const h4 = prevElement.querySelector('h4');
        if (h4) {
          monthYearInfo = parseMonthYear(h4.textContent);
          break;
        }
        prevElement = prevElement.previousElementSibling;
      }
      if (monthYearInfo) break;
      parent = parent.parentElement;
    }
  }

  return monthYearInfo;
}

// Scan calendar for ALL dates (available and unavailable) - for date picker UI
function scanAllCalendarDates(dataTarget) {
  const dates = [];
  const targetId = dataTarget.replace('#', '');
  const calendarContainer = document.getElementById(targetId);

  if (!calendarContainer) {
    return dates;
  }

  // Find all tables within the calendar container
  const tables = calendarContainer.querySelectorAll('table');

  tables.forEach(table => {
    const monthYearInfo = findMonthYearForTable(table, calendarContainer);

    // Find ALL date cells (both alert-secondary and alert-success)
    const allDateCells = table.querySelectorAll('td.alert-secondary, td.alert-success');

    allDateCells.forEach(cell => {
      // Check if there's an <a> tag (available date)
      const link = cell.querySelector('a');
      let day = null;
      let href = null;
      let isAvailable = false;

      if (link) {
        // Available date - extract from link
        const text = link.textContent.trim();
        const dayMatch = text.match(/^(\d+)/);
        if (dayMatch) {
          day = parseInt(dayMatch[1]);
          href = link.getAttribute('href');
          isAvailable = true;
        }
      } else {
        // Unavailable date - extract from cell text
        const text = cell.textContent.trim();
        const dayMatch = text.match(/^(\d+)/);
        if (dayMatch) {
          day = parseInt(dayMatch[1]);
          isAvailable = false;
        }
      }

      if (day !== null) {
        let month = monthYearInfo ? monthYearInfo.month : null;
        let year = monthYearInfo ? monthYearInfo.year : null;

        // Try to extract date from href for verification (if available)
        if (href) {
          const hrefDateMatch = href.match(/day=(\d{4})-(\d{2})-(\d{2})/);
          if (hrefDateMatch) {
            year = parseInt(hrefDateMatch[1]);
            month = parseInt(hrefDateMatch[2]);
          }
        }

        dates.push({
          day: day,
          month: month,
          year: year,
          monthName: monthYearInfo ? monthYearInfo.monthName : null,
          href: href,
          isAvailable: isAvailable
        });
      }
    });
  });

  return dates;
}

// Scan calendar for ONLY available dates (those with href) - for monitoring
function scanAvailableDates(dataTarget) {
  const dates = [];
  const targetId = dataTarget.replace('#', '');
  const calendarContainer = document.getElementById(targetId);

  if (!calendarContainer) {
    return dates;
  }

  // Find all tables within the calendar container
  const tables = calendarContainer.querySelectorAll('table');

  tables.forEach(table => {
    const monthYearInfo = findMonthYearForTable(table, calendarContainer);

    // Find only available date cells (those with <a> tags)
    const availableCells = table.querySelectorAll('td.alert-success a');

    availableCells.forEach(link => {
      const href = link.getAttribute('href');
      const text = link.textContent.trim();

      // Extract day number using regex
      const dayMatch = text.match(/^(\d+)/);
      if (dayMatch && href) {
        const day = parseInt(dayMatch[1]);

        // Also try to extract date from href for verification
        const hrefDateMatch = href.match(/day=(\d{4})-(\d{2})-(\d{2})/);
        let month = monthYearInfo ? monthYearInfo.month : null;
        let year = monthYearInfo ? monthYearInfo.year : null;

        if (hrefDateMatch) {
          year = parseInt(hrefDateMatch[1]);
          month = parseInt(hrefDateMatch[2]);
        }

        dates.push({
          day: day,
          month: month,
          year: year,
          monthName: monthYearInfo ? monthYearInfo.monthName : null,
          href: href,
          element: link
        });
      }
    });
  });

  return dates;
}

// Check if a date matches any of the selected dates
function dateMatches(date, selectedDates) {
  return selectedDates.some(selected => {
    return selected.day === date.day &&
           selected.month === date.month &&
           selected.year === date.year;
  });
}

// Find and select a time slot by navigating directly to its URL
// This bypasses the onclick="confirmTC()" which would show a confirm dialog
async function selectTimeSlot() {
  // Find tables with class "table table-bordered table-responsive"
  const tables = document.querySelectorAll('table.table.table-bordered.table-responsive');

  for (const table of tables) {
    // Check if this table contains <a> tags with href
    const links = table.querySelectorAll('a[href]');
    if (links.length > 0) {
      console.log('CZU Extension: Found', links.length, 'time slots, selecting first one...');

      // Get the first available slot
      const firstLink = links[0];
      const href = firstLink.getAttribute('href');

      console.log('CZU Extension: Navigating directly to:', firstLink.textContent.trim());
      console.log('CZU Extension: URL:', href);

      // Navigate directly to the URL instead of clicking
      // This bypasses the onclick="confirmTC()" confirm dialog entirely
      window.location.href = href;

      return true;
    }
  }

  return false;
}

// Main monitoring function
async function monitorForAvailability() {
  const state = await chrome.runtime.sendMessage({ action: 'getState' });

  if (!state.isMonitoring) {
    return;
  }

  const selectedTest = state.selectedTest;
  const selectedDates = state.selectedDates;

  if (!selectedTest || !selectedDates || selectedDates.length === 0) {
    console.log('CZU Extension: No test or dates selected');
    return;
  }

  console.log('CZU Extension: Monitoring for dates:', selectedDates);

  // Click the test button to expand calendar
  const clicked = await clickTestButton(selectedTest.dataTarget);
  if (!clicked) {
    console.log('CZU Extension: Could not find test button, retrying...');
    scheduleRefresh();
    return;
  }

  // Wait a bit more for calendar to fully load
  await sleep(300);

  // Scan for available dates (only those with href)
  const availableDates = scanAvailableDates(selectedTest.dataTarget);
  console.log('CZU Extension: Available dates:', availableDates);

  // Check if any selected date is available
  for (const date of availableDates) {
    if (dateMatches(date, selectedDates)) {
      console.log('CZU Extension: Found matching date!', date);

      // Update state to timeslot phase
      await chrome.runtime.sendMessage({
        action: 'setState',
        state: { currentPhase: 'timeslot' }
      });

      // Click the date link
      date.element.click();
      return;
    }
  }

  // No matching date found, schedule refresh
  console.log('CZU Extension: No matching date available, refreshing...');
  scheduleRefresh();
}

// Schedule a page refresh with random delay
function scheduleRefresh() {
  const delay = randomInt(2000, 8000); // 2-8 seconds
  console.log(`CZU Extension: Refreshing in ${delay}ms...`);
  setTimeout(() => {
    location.reload();
  }, delay);
}

// Handle time slot page
async function handleTimeSlotPage() {
  const state = await chrome.runtime.sendMessage({ action: 'getState' });

  if (!state.isMonitoring || state.currentPhase !== 'timeslot') {
    return;
  }

  console.log('CZU Extension: On time slot page, selecting slot...');

  // Wait for page to fully load
  await sleep(500);

  // selectTimeSlot is async - need to await it
  const success = await selectTimeSlot();

  if (success) {
    // Registration initiated
    console.log('CZU Extension: Slot selected, registration initiated!');

    const testName = state.selectedTest ? state.selectedTest.name : 'Unknown test';

    // Show notification
    chrome.runtime.sendMessage({
      action: 'showNotification',
      title: 'Test Registration Successful!',
      message: `Successfully registered for: ${testName}`
    });

    // Clear monitoring state
    await chrome.runtime.sendMessage({
      action: 'setState',
      state: {
        isMonitoring: false,
        currentPhase: 'idle'
      }
    });
  } else {
    console.log('CZU Extension: No time slots available, going back...');
    // Go back to calendar page and retry
    await chrome.runtime.sendMessage({
      action: 'setState',
      state: { currentPhase: 'calendar' }
    });
    history.back();
  }
}

// Detect current page type
function detectPageType() {
  // Check if we're on a time slot selection page
  const tables = document.querySelectorAll('table.table.table-bordered.table-responsive');
  for (const table of tables) {
    const links = table.querySelectorAll('a[href*="slot="]');
    if (links.length > 0) {
      return 'timeslot';
    }
  }

  // Check if we're on a calendar page
  const testButtons = document.querySelectorAll('span.btn.btn-primary[data-target^="#test"]');
  if (testButtons.length > 0) {
    return 'calendar';
  }

  return 'unknown';
}

// Message handler for popup communication
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'scanTests') {
    const tests = findAllTests();
    sendResponse({ tests: tests });
  }

  if (message.action === 'scanCalendar') {
    (async () => {
      await clickTestButton(message.dataTarget);
      await sleep(300);
      // Use scanAllCalendarDates to show ALL dates (including unavailable)
      const dates = scanAllCalendarDates(message.dataTarget);
      sendResponse({ dates: dates });
    })();
    return true; // Keep channel open for async response
  }

  if (message.action === 'startMonitoring') {
    (async () => {
      await chrome.runtime.sendMessage({
        action: 'setState',
        state: {
          selectedTest: message.test,
          selectedDates: message.dates,
          isMonitoring: true,
          currentPhase: 'calendar',
          originalUrl: window.location.href
        }
      });
      // Start monitoring immediately
      monitorForAvailability();
      sendResponse({ success: true });
    })();
    return true;
  }

  if (message.action === 'stopMonitoring') {
    (async () => {
      await chrome.runtime.sendMessage({
        action: 'setState',
        state: {
          isMonitoring: false,
          currentPhase: 'idle'
        }
      });
      sendResponse({ success: true });
    })();
    return true;
  }
});

// Wait for page to be fully loaded and buttons to be available
async function waitForPageReady() {
  // Wait for document to be ready
  if (document.readyState !== 'complete') {
    await new Promise(resolve => {
      window.addEventListener('load', resolve, { once: true });
    });
  }

  // Wait a bit more for dynamic content
  await sleep(500);

  // Wait for test buttons to appear (max 5 seconds)
  for (let i = 0; i < 25; i++) {
    const buttons = document.querySelectorAll('span.btn.btn-primary[data-target^="#test"]');
    if (buttons.length > 0) {
      console.log('CZU Extension: Page ready, found', buttons.length, 'test buttons');
      return true;
    }
    await sleep(200);
  }

  console.log('CZU Extension: No test buttons found on page');
  return false;
}

// Initialize on page load
async function init() {
  const state = await chrome.runtime.sendMessage({ action: 'getState' });

  if (state.isMonitoring) {
    console.log('CZU Extension: Monitoring active, waiting for page to be ready...');

    // Wait for page to be fully loaded
    const pageReady = await waitForPageReady();

    const pageType = detectPageType();
    console.log('CZU Extension: Page type:', pageType, 'Phase:', state.currentPhase);

    if (state.currentPhase === 'calendar' && pageType === 'calendar' && pageReady) {
      // Continue monitoring calendar page
      monitorForAvailability();
    } else if (state.currentPhase === 'timeslot' || pageType === 'timeslot') {
      // Handle time slot page
      handleTimeSlotPage();
    } else if (pageType === 'calendar' && pageReady) {
      // We might have navigated back, resume calendar monitoring
      await chrome.runtime.sendMessage({
        action: 'setState',
        state: { currentPhase: 'calendar' }
      });
      monitorForAvailability();
    }
  }
}

// Run initialization
init();
