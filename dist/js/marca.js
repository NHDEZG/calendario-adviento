/* Manual de marca — muestras de ventanas · desarrollado por analize */
(() => {
  'use strict';
  const D = window.AdventDecor;

  const combos = [
    ['Rosa', 'Número blanco', 10],
    ['Rosado palo', 'Número frambuesa', 12],
    ['Blanco', 'Número frambuesa', 9],
    ['Frambuesa', 'Número blanco', 6],
  ];
  document.getElementById('combos').innerHTML = combos.map(([name, rule, day]) =>
    `<figure><div class="tile">${D.face(day)}</div><figcaption>${name}<span>${rule}</span></figcaption></figure>`).join('');

  const pats = [['Lunares', 2], ['Rayas', 3], ['Cuadrillé', 5], ['Liso', 15]];
  document.getElementById('patterns').innerHTML = pats.map(([name, day]) =>
    `<figure><div class="pat">${D.face(day)}</div><figcaption class="t-label" style="margin-top:10px;color:var(--rosa)">${name}</figcaption></figure>`).join('');

  document.getElementById('anatomyTile').insertAdjacentHTML('beforeend', D.face(7));
  document.getElementById('allTiles').innerHTML = Array.from({ length: 24 }, (_, i) => `<div class="tile">${D.face(i + 1)}</div>`).join('');
})();
