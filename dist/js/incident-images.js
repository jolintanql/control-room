/* Incident image attachments with optional map placement. */
(function () {
  'use strict';
  var esc = U.esc;
  var accept = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';

  function rows(id) {
    return Store.where('incident_images', function (row) { return row.incident_id === id; }).slice().reverse();
  }

  function title(row) { return row.caption || row.filename || 'Incident image'; }

  function list(id) {
    var images = rows(id);
    return images.length ? '<div class="incident-image-grid">'+images.map(function (row) {
      return '<button type="button" class="incident-image-card" data-incident-image="'+esc(row.id)+'">'+
        '<img loading="lazy" src="'+esc(row.src)+'" alt=""><span>'+esc(title(row))+'</span></button>';
    }).join('')+'</div>' : '';
  }

  function openUpload(id, onSave) {
    if (!Store.get('incidents', id)) return;
    var src = null, filename = '', request = 0;
    var d = UI.dialog({title:'Upload image', icon:'image',
      body:'<form class="incident-image-upload" id="incident-image-upload-form"><label class="incident-form-field">Image<input type="file" accept="'+accept+'" required></label>'+
        '<p class="incident-image-error" role="status" hidden></p><img class="incident-image-preview" alt="Selected image" hidden>'+
        '<label class="incident-form-field">Caption (optional)<textarea rows="2" maxlength="240" placeholder="Add a caption…"></textarea></label></form>',
      foot:'<button type="button" class="btn" data-upload-cancel>Cancel</button><button type="submit" form="incident-image-upload-form" class="btn primary" disabled>Upload image</button>',
      onClose:function () { request++; }});
    d.el.classList.add('incident-image-dialog');
    d.el.setAttribute('aria-label','Upload image');
    var form = d.body.querySelector('form'), file = form.querySelector('input'), caption = form.querySelector('textarea');
    var preview = form.querySelector('img'), status = form.querySelector('[role="status"]'), submit = d.el.querySelector('[type="submit"]');
    d.el.querySelector('[data-upload-cancel]').onclick = function () { d.close(); };
    file.onchange = async function () {
      var token = ++request, selection = file.files[0];
      src = null; submit.disabled = true; preview.hidden = true; status.hidden = true;
      if (!selection) return;
      try {
        var image = await PoiUpload.read(selection);
        if (token !== request) return;
        src = image; filename = selection.name; preview.src = src; preview.hidden = false; submit.disabled = false;
      } catch (error) {
        if (token !== request) return;
        status.textContent = error.message; status.hidden = false;
      }
    };
    form.onsubmit = function (event) {
      event.preventDefault();
      if (!src || submit.disabled) return;
      submit.disabled = true;
      var row;
      try {
        row=Store.insert('incident_images',{incident_id:id,src:src,filename:filename,caption:caption.value.trim(),created_at:new Date().toISOString()});
      } catch(error) {
        status.textContent=error.message;status.hidden=false;submit.disabled=false;return;
      }
      d.close();
      if (onSave) onSave(row);
    };
  }

  function view(id, imageId, onRemove, onPlot) {
    var row = Store.get('incident_images', imageId);
    if (!row || row.incident_id !== id) return;
    var d = UI.dialog({title:title(row),icon:'image',
      body:'<figure class="incident-image-figure"><img class="incident-image-full" src="'+esc(row.src)+'" alt="Attached image">'+
        (row.caption?'<figcaption>'+esc(row.caption)+'</figcaption>':'')+'</figure>',
      foot:'<button type="button" class="btn" data-image-remove>Remove image</button><button type="button" class="btn" data-image-done>Done</button>'+
        (onPlot?'<button type="button" class="btn primary" data-image-plot>'+(row.map_point?'Move on SIT PIC':'Place on SIT PIC')+'</button>':'')});
    d.el.classList.add('incident-image-dialog');
    var place=d.el.querySelector('[data-image-plot]');
    if(place)place.onclick=function(){d.close();onPlot(row);};
    d.el.querySelector('[data-image-done]').onclick=function(){d.close();};
    d.el.querySelector('[data-image-remove]').onclick=function(){
      var confirm=UI.dialog({title:'Remove image?',body:'<p>Remove this image from the incident’s resources?</p>',
        foot:'<button type="button" class="btn" data-image-cancel>Cancel</button><button type="button" class="btn primary" data-image-confirm>Remove image</button>'});
      confirm.el.classList.add('incident-image-dialog');
      confirm.el.querySelector('[data-image-cancel]').onclick=function(){confirm.close();};
      confirm.el.querySelector('[data-image-confirm]').onclick=function(){
        Store.remove('incident_images',row.id);
        confirm.close();d.close();if(onRemove)onRemove();
      };
    };
  }
  window.IncidentImages={rows:rows,list:list,openUpload:openUpload,view:view};
})();
