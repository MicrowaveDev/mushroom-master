      const cards = await page.locator('.base-card').evaluateAll(elements => elements.map(el => {
        const range = document.createRange();
        range.selectNodeContents(el.lastChild);
        const label = range.getBoundingClientRect();
        const rect = el.getBoundingClientRect();
        return {
          text: el.textContent.trim(), width: rect.width, height: rect.height,
          left: label.left - rect.left, right: rect.right - label.right,
          font: getComputedStyle(el).fontSize, image: el.querySelector('img').naturalWidth
        };
      }));
      await writeFile(raw + '/' + width + '-' + row + '-cards.json', JSON.stringify(cards,null,2));
      expect(cards).toHaveLength(3);
      for (const card of cards) {
        expect(Math.min(card.width, card.height)).toBeGreaterThanOrEqual(44);
        expect(Math.min(card.left, card.right)).toBeGreaterThanOrEqual(4);
        expect(card.image).toBeGreaterThan(0);
      }
