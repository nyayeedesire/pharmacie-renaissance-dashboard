const { run } = require('./fixture.cjs');
run(async (setup) => {
  for (const w of [1360, 360, 390]) {
    const p = await setup(w);
    console.log(
      w,
      await p.evaluate(() => [
        document.body.scrollWidth,
        document.querySelectorAll('form').length,
        document.getElementById('heroKpis').innerText.slice(0, 100),
        [...document.querySelectorAll('*')]
          .filter(
            (x) =>
              x.offsetWidth &&
              x.getBoundingClientRect().right > window.innerWidth + 1 &&
              !x.closest('.tbl-wrap,.entry-tabs,.mobile-chips,[id^=svg]'),
          )
          .slice(0, 10)
          .map((x) => x.id || x.className),
      ]),
    );
    if (process.env.CAPTURE) await p.screenshot({ path: '../demo-' + w + '.png' });
  }
});
