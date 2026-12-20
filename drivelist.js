/* Lista as fotos e vídeos da pasta do Google Drive.
   1.º tenta a Drive API com a chave (rápido, não depende do Apps Script);
   2.º se falhar, pede ao Apps Script (?action=fotos).
   Devolve sempre a mesma ordem (data de criação) para a numeração #N bater certo entre /enviarfoto e /fotogaleria. */
var DRIVE = {
  FOLDER: '1p6SBEPPcAScpjUPM8BfmFEV424V_UMw0',
  KEY: 'AIzaSyD3Hue2yC3gjeTwywOTNq5gapS4t7bs-ZE',
  SCRIPT: 'https://script.google.com/macros/s/AKfycbxRUPWH6DDA3T0zifNS9sSLvsWcmyugGyagqXpk1QJNqS7PIVmhFE5iJD5V3gp9J9QD/exec',
  err: '', via: ''
};
(function () { try { var k = new URLSearchParams(location.search).get('key'); if (k) localStorage.setItem('drive-key', k); k = k || localStorage.getItem('drive-key'); if (k) DRIVE.KEY = k; } catch (e) {} })();

function driveMeta(ds) {
  ds = String(ds || '');
  var g = function (re) { var m = ds.match(re); return m ? m[1].trim() : ''; };
  return { by: g(/Enviad[oa] por:\s*(.*)/), leg: g(/Legenda:\s*(.*)/), rot: Number(g(/Rodar:\s*(\d+)/)) || 0 };
}
function driveApiList() {
  var out = [];
  function page(tok) {
    var u = 'https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent("'" + DRIVE.FOLDER + "' in parents and trashed=false") +
      '&fields=' + encodeURIComponent('nextPageToken,files(id,mimeType,createdTime,description)') +
      '&pageSize=1000&orderBy=createdTime&key=' + encodeURIComponent(DRIVE.KEY) + (tok ? '&pageToken=' + encodeURIComponent(tok) : '') + '&t=' + Date.now();
    return fetch(u, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { var m = t; try { m = JSON.parse(t).error.message; } catch (e) {} throw new Error('Drive API ' + r.status + ': ' + String(m).slice(0, 140)); });
      return r.json();
    }).then(function (d) {
      (d.files || []).forEach(function (f) {
        var v = /^video\//.test(f.mimeType); if (!v && !/^image\//.test(f.mimeType)) return;
        var m = driveMeta(f.description);
        out.push({ id: f.id, t: Date.parse(f.createdTime) || 0, v: v ? 1 : 0, by: m.by, leg: m.leg, rot: m.rot });
      });
      return d.nextPageToken ? page(d.nextPageToken) : out;
    });
  }
  return page('');
}
function driveScriptList() {
  return fetch(DRIVE.SCRIPT + '?action=fotos&t=' + Date.now()).then(function (r) {
    if (!r.ok) throw new Error('Apps Script ' + r.status); return r.text();
  }).then(function (t) {
    var d; try { d = JSON.parse(t); } catch (e) { throw new Error('o Apps Script devolveu uma página em vez de dados (precisa de nova autorização ou de nova implementação)'); }
    if (!d || !d.ok) throw new Error('Apps Script: ' + ((d && (d.error || d.err)) || 'resposta inválida'));
    return d.fotos || [];
  });
}
/* Promise com a lista (ou rejeita com a explicação dos dois erros) */
function driveList() {
  var e1 = '';
  var p = DRIVE.KEY ? driveApiList().then(function (a) { DRIVE.via = 'api'; return a; })
    .catch(function (e) { e1 = String(e.message || e); return driveScriptList().then(function (a) { DRIVE.via = 'script'; return a; }); })
    : driveScriptList().then(function (a) { DRIVE.via = 'script'; return a; });
  return p.then(function (a) {
    a.sort(function (x, y) { return x.t - y.t; });
    a.forEach(function (f, i) { f.num = i + 1; });
    DRIVE.err = '';
    return a;
  }).catch(function (e) {
    DRIVE.err = (e1 ? e1 + ' · ' : '') + String(e.message || e);
    throw new Error(DRIVE.err);
  });
}
