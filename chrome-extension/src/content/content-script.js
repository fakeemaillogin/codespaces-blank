/**
 * Content script - injected into web pages
 * Listens for tab capture requests
 */

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'CAPTURE_TAB_TEXT') {
    try {
      const text = document.body.innerText;
      sendResponse({
        success: true,
        content: text.substring(0, 5000), // Limit to first 5000 characters
        title: document.title,
        url: window.location.href,
      });
    } catch (error) {
      sendResponse({
        success: false,
        error: error.message,
      });
    }
  }
});
