"""Only in the disposable diagnostic clone. H3a hides Arena while the menu is open."""
from pathlib import Path
assert Path.cwd().name.startswith('h13.') and not Path('.env').exists()
spec = Path('tests/game/home-field-audit.spec.js')
text = spec.read_text()
check = "    await expect(action).toHaveAccessibleName('Enter Arena');"
assert text.count(check) == 1
spec.write_text(text.replace(check, """    await expect(action).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
""" + check))
