const webAccess = { origins: ['http://*/*', 'https://*/*'] };

export function hasAllTabsAccess(): Promise<boolean> {
  return chrome.permissions.contains(webAccess);
}

// Call directly from the button's click handler to preserve the user gesture.
export function changeAccess(enable: boolean): Promise<boolean> {
  return enable ? chrome.permissions.request(webAccess) : chrome.permissions.remove(webAccess);
}
