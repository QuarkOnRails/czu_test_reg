// CZU Test Registration - Background Service Worker

// Handle messages from content script and popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'showNotification') {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: message.title,
      message: message.message,
      priority: 2
    });
    sendResponse({ success: true });
  }

  if (message.action === 'getState') {
    chrome.storage.local.get([
      'selectedTest',
      'selectedDates',
      'isMonitoring',
      'currentPhase',
      'originalUrl'
    ], (result) => {
      sendResponse(result);
    });
    return true; // Keep channel open for async response
  }

  if (message.action === 'setState') {
    chrome.storage.local.set(message.state, () => {
      sendResponse({ success: true });
    });
    return true;
  }

  if (message.action === 'clearState') {
    chrome.storage.local.clear(() => {
      sendResponse({ success: true });
    });
    return true;
  }
});

// Initialize default state on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({
    selectedTest: null,
    selectedDates: [],
    isMonitoring: false,
    currentPhase: 'idle',
    originalUrl: null
  });
});
