browser.runtime.onStartup.addListener(async () => {
  const startupUrl = browser.runtime.getURL("newtab.html");
  const [activeTab] = await browser.tabs.query({
    active: true,
    lastFocusedWindow: true
  });

  if (activeTab) {
    await browser.tabs.update(activeTab.id, { url: startupUrl });
  } else {
    await browser.tabs.create({ url: startupUrl });
  }
});
