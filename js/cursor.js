/* The sparkle: a four-point star made of dots. Mouse only. */
export function sparkle() {
  if (!matchMedia('(pointer: fine)').matches) return;
  const dots = [[20, 20, 4.2]];
  for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const [d, r] of [[7, 2.8], [12.5, 1.9], [17.5, 1.1]]) dots.push([20 + x * d, 20 + y * d, r]);
  for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) dots.push([20 + x * 5.5, 20 + y * 5.5, 1.3]);

  const spark = document.createElement('div');
  spark.className = 'spark';
  spark.setAttribute('aria-hidden', 'true');
  spark.innerHTML = `<svg width="24" height="24" viewBox="0 0 40 40">${dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</svg>`;
  document.body.append(spark);
  document.documentElement.classList.add('has-spark');

  let hot = false;
  let down = false;
  const shape = () => { spark.firstChild.style.transform = down ? 'rotate(45deg) scale(.7)' : hot ? 'rotate(45deg) scale(1.3)' : 'none'; };
  addEventListener('pointermove', (e) => {
    spark.style.opacity = '1';
    spark.style.transform = `translate3d(${e.clientX - 12}px, ${e.clientY - 12}px, 0)`;
    hot = Boolean(e.target.closest?.('a, button'));
    shape();
  });
  addEventListener('pointerdown', () => { down = true; shape(); });
  addEventListener('pointerup', () => { down = false; shape(); });
  document.documentElement.addEventListener('mouseleave', () => { spark.style.opacity = '0'; });
}
