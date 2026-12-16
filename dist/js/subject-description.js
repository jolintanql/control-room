/* Operator-entered descriptions sit alongside camera observations. */
(function () {
  'use strict';
  const groups = [
    ['sex', 'Sex', ['Male', 'Female']],
    ['build', 'Build', ['Slim', 'Medium', 'Heavy']],
    ['age', 'Age', ['Teen', 'Adult', 'Elderly']],
    ['height', 'Height', ['Short', 'Tall']],
    ['top', 'Top', ['Collared shirt', 'T-shirt', 'Long-sleeve shirt', 'Singlet', 'Jacket / hoodie', 'Dress', 'Bare-chested'], 'top'],
    ['bottom', 'Bottom', ['Long pants', 'Jeans', 'Shorts', 'Skirt'], 'bottom'],
    ['shoes', 'Shoes', ['Slippers', 'Covered shoes', 'Barefoot'], 'shoes'],
    ['accessories', 'Accessories', ['Backpack', 'Sling bag', 'Pouch', 'Mask', 'Cap', 'Glasses', 'Helmet'], 'accessories'],
    ['weapon','Weapon',['Weapon seen','No weapon seen']],
    ['tattoo','Tattoo',['Tattoo seen','No tattoo seen']]
  ];
  const colours = {
    Black: '#25262a', White: '#ffffff', Grey: '#a6aab3', Red: '#ef555a',
    Orange: '#f68e43', Yellow: '#f3cd51', Green: '#68ab60', Blue: '#5c9fec',
    Purple: '#ac81e1', Pink: '#f08ab7', Brown: '#a2765d', Beige: '#d8c4a2'
  };
  const paths = {
    top: 'M8 4 3 7l2 5 3-1v9h8v-9l3 1 2-5-5-3c-1 3-7 3-8 0Z',
    bottom: 'M6 4h12l1 16h-5l-2-10-2 10H5Z',
    shoes: 'M4 8h5l3 5 7 2a3 3 0 0 1 1 4H4Z',
    accessories: 'M9 7V5a3 3 0 0 1 6 0v2m-8 0h10l2 13H5Z',
    Cap: 'M4 15a7 7 0 0 1 14 0l3 2H4Z',
    Mask: 'M4 8l8 2 8-2v7l-8 4-8-4Z',
    Glasses: 'M2 9h8v6H2Zm12 0h8v6h-8Zm-4 2h4',
    Helmet: 'M4 15v-3a8 8 0 0 1 16 0v3h-6l-2 4H4Z',
    Shorts: 'M6 4h12l2 13h-6l-2-5-2 5H4Z',
    Skirt: 'M8 5h8l4 14H4Z',
    Dress: 'M8 3h3v4h2V3h3l1 6-2 2 5 9H4l5-9-2-2Z',
    Singlet: 'M7 4h3l2 4 2-4h3l1 6-2 2v8H8v-8l-2-2Z',
    'Long-sleeve shirt': 'M8 4 4 6 2 17h4l2-7v10h8V10l2 7h4L20 6l-4-2c-1 3-7 3-8 0Z',
    'Jacket / hoodie': 'M8 4 4 6 2 17h4l2-7v10h8V10l2 7h4L20 6l-4-2-4 3Zm4 3v13',
    'Collared shirt': 'M8 4 3 7l2 5 3-1v9h8v-9l3 1 2-5-5-3-4 4Zm4 4v12'
  };
  Object.assign(paths, {
    'Bare-chested': 'M8 3q4 3 8 0l5 5-3 4-2-2v11H8V10l-2 2-3-4Z',
    Barefoot: 'M7 4q4-3 6 1l2 7q6 3 4 6-1 3-6 2l-4-5Q5 9 7 4Z',
    'Sling bag': 'M6 4l12 11-2 2L4 5Zm4 9h11v7H10Z',
    Pouch: 'M2 9h20v3H2Zm5 3h11v6l-3 2H9l-2-2Z'
  });
  const esc = U.esc;

  function summary(description) {
    if (!description) return '';
    const traits = groups.slice(0, 4).map(([key]) => description[key]?.[0]?.label).filter(Boolean);
    return [traits.join(', '), ...groups.slice(4).map(([key]) =>
      (description[key] || []).map(item => [item.colour, item.label].filter(Boolean).join(' ')).join(', ')
    ), description.weapon?.length && description.weapon[0].label==='Weapon seen' && description.weaponDetail, description.tattoo?.length && description.tattoo[0].label==='Tattoo seen' && description.tattooDetail, description.notes].filter(Boolean).join(' · ');
  }

  let avatarCount = 0;

  function card(person) {
    const line = summary(person.operator_description);
    return '<div class="subject-outfit-card">' +
      (line ? '<div><p class="subject-description"><strong>Recorded description</strong><br>' + esc(line) + '</p></div>' : '') +
      '<button type="button" class="btn sm" data-subject-outfit="' + esc(person.id) + '">' +
      (line ? 'Edit subject description' : 'Describe subject') + '</button></div>';
  }

  function edit(description, trigger, save, fallbackFocus) {
    const draft = JSON.parse(JSON.stringify(description || {}));
    const dialog = document.createElement('dialog');
    dialog.className = 'subject-outfit-dialog';
    dialog.setAttribute('aria-labelledby', 'subject-outfit-title');
    dialog.innerHTML = '<form><header class="subject-header"><h2 id="subject-outfit-title">Subject description</h2>' +
      '<button type="button" class="btn subject-close" aria-label="Close subject description" data-cancel>×</button></header>' +
      '<div class="subject-outfit-layout">' +
      '<div class="subject-outfit-body">' +
      '<section class="subject-physical" aria-labelledby="subject-physical-title"><h3 id="subject-physical-title">Physical details</h3><div data-traits></div></section><div data-options></div>' +
      '<label>Other details<textarea rows="2" maxlength="1000"></textarea></label></div></div>' +
      '<footer>' +
      '<button type="button" class="btn" data-cancel>Cancel</button><button type="submit" class="btn primary">Save description</button></footer></form>';
    const options = dialog.querySelector('[data-options]');
    const traits = dialog.querySelector('[data-traits]');
    const notes = dialog.querySelector('textarea');
    notes.value = draft.notes || '';
    let activeAccessory;
    function refresh(key) {
      const group = groups.find(([groupKey]) => groupKey === key);
      const [, title, labels, icon] = group;
      const selected = draft[key] || [];
      const field = dialog.querySelector('[data-group="' + key + '"]');
      field.innerHTML = '<legend>' + title + '</legend><div class="subject-outfit-options">' + labels.map((label, index) => {
        const item = selected.find(value => value.label === label);
        const path = icon && (paths[label] || paths[icon]);
        return '<button type="button" class="btn" data-item="' + index + '" aria-pressed="' + Boolean(item) + '">' +
          (path ? '<svg aria-hidden="true" viewBox="0 0 24 24" style="--swatch:' + (colours[item?.colour] || '#8299b2') + '"><path d="' + path + '"/></svg>' : '') +
          esc(label) + '</button>';
      }).join('') + '</div>';
      if ((key==='weapon'||key==='tattoo') && selected[0]?.label===labels[0]) {
        const detail=document.createElement('input');
        detail.type='text';
        detail.maxLength=150;
        detail.placeholder=key==='weapon'?'Type or description':'Location or description';
        detail.setAttribute('aria-label',title+' details');
        detail.value=draft[key+'Detail']||'';
        detail.oninput=()=>{draft[key+'Detail']=detail.value.trim();};
        field.append(detail);
      }
      if (!icon) return;

      const item = selected.find(value => key === 'accessories' && value.label === activeAccessory) || selected[selected.length - 1];
      const enabled = item && !['Barefoot', 'Bare-chested'].includes(item.label);
      if(!enabled)return;
      field.dataset.target = item.label;
      const target = selected.length > 1
        ? '<label>Colour for <select data-colour-target>' + selected.map(value =>
          '<option' + (value === item ? ' selected' : '') + '>' + esc(value.label) + '</option>').join('') + '</select></label>'
        : '';
      field.insertAdjacentHTML('beforeend', '<div class="subject-colour-panel">' + target +
        '<div class="subject-outfit-colours" role="group" aria-label="' + esc(item?.label || title) + ' colour">' +
        Object.entries(colours).map(([name, hex]) => '<button type="button" class="btn" data-colour="' + name + '" aria-label="' + name +
          '" title="' + name + '" ' + (enabled ? '' : 'disabled') + ' aria-pressed="' + (item?.colour === name) +
          '"><i aria-hidden="true" style="background:' + hex + '"></i></button>').join('') + '</div></div>');
    }
    groups.forEach(([key, , , icon]) => {
      const field = document.createElement('fieldset');
      field.dataset.group = key;
      (icon ? options : traits).append(field);
      refresh(key);
    });
    dialog.addEventListener('change', event => {
      if (!event.target.matches('[data-colour-target]')) return;
      const key = event.target.closest('fieldset').dataset.group;
      activeAccessory = event.target.value;
      refresh(key);
      options.querySelector('[data-group="' + key + '"] select').focus();
    });
    dialog.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button?.closest('fieldset')) return;
      const key = button.closest('fieldset').dataset.group;
      const [, , labels] = groups.find(([groupKey]) => groupKey === key);
      const selected = draft[key] || [];
      if (button.dataset.item !== undefined) {
        const label = labels[Number(button.dataset.item)];
        const item = selected.find(value => value.label === label);
        draft[key] = item ? selected.filter(value => value !== item) : key === 'accessories' ? [...selected, {label}] : [{label}];
        if (key === 'accessories' && !item) activeAccessory = label;
      } else {
        const item = selected.find(value => value.label === button.closest('fieldset').dataset.target);
        item.colour = item.colour === button.dataset.colour ? '' : button.dataset.colour;
      }
      const attribute = ['item', 'colour'].find(name => button.dataset[name] !== undefined);
      const selector = '[data-' + attribute + '="' + button.dataset[attribute] + '"]';
      refresh(key);
      dialog.querySelector('[data-group="' + key + '"] ' + selector)?.focus();
    });
    notes.addEventListener('input', () => { draft.notes = notes.value.trim(); });
    dialog.querySelectorAll('[data-cancel]').forEach(button => { button.onclick = () => dialog.close(); });
    dialog.querySelector('form').onsubmit = event => {
      event.preventDefault();
      if (save(summary(draft) ? draft : null) === false) return;
      dialog.close();
    };
    dialog.addEventListener('close', () => {
      dialog.remove();
      (trigger.isConnected ? trigger : fallbackFocus?.())?.focus({preventScroll: true});
    });
    document.body.append(dialog);
    dialog.showModal();
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-subject-outfit]');
    const person = button && Store.get('pois', button.dataset.subjectOutfit);
    if (!person) return;
    edit(person.operator_description, button, description => {
      Store.update('pois', person.id, {operator_description: description});
      U.emit('data');
    }, () => Array.from(document.querySelectorAll('[data-subject-outfit]'))
      .find(control => control.dataset.subjectOutfit === person.id));
  });
  window.SubjectDescription = {card, edit, summary};
})();
