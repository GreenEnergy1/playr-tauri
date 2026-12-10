export function createThemeController({
  invoke,
  titlebarIcon,
  themeToggleButton,
  iconUrls
}) {
  function applyTheme(theme) {
    const activeTheme = theme === 'dark' ? 'dark' : 'light';
    document.body.dataset.theme = activeTheme;
    localStorage.setItem('playr-theme', activeTheme);

    if (titlebarIcon) {
      titlebarIcon.src = iconUrls[activeTheme] || iconUrls.light;
    }

    const nextTheme = activeTheme === 'dark' ? 'light' : 'dark';
    themeToggleButton.setAttribute('aria-label', `Switch to ${nextTheme} theme`);
    themeToggleButton.title = `Switch to ${nextTheme} theme`;
  }

  async function loadSavedTheme() {
    const savedTheme = await invoke('load_theme');
    applyTheme(savedTheme);
  }

  async function toggleTheme() {
    const nextTheme = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
    const savedTheme = await invoke('save_theme', { theme: nextTheme });
    applyTheme(savedTheme);
  }

  return { applyTheme, loadSavedTheme, toggleTheme };
}
