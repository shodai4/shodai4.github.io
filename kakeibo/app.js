(function () {
  'use strict';

  var API = 'https://xxzmrdfroqeflfgszgls.supabase.co/functions/v1/kakeibo';
  var TOKEN_KEY = 'kakeibo_token';

  var state = {
    token: localStorage.getItem(TOKEN_KEY) || '',
    ym: '',
    data: null,
    person: 'sho',
    sign: -1,
    tab: 'input',
    editId: null,
    editPerson: 'sho',
    editSign: -1,
    editingFixedId: null
  };

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function fmt(n) { return Number(n || 0).toLocaleString('ja-JP'); }
  function personName(key) { return key === 'moe' ? '萌' : '翔'; }

  // ---------------------------------------------------------------- API

  function api(path, options) {
    options = options || {};
    var headers = { 'Content-Type': 'application/json' };
    if (state.token) headers.Authorization = 'Bearer ' + state.token;
    return fetch(API + path, {
      method: options.method || 'GET',
      headers: headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
        if (res.status === 401) {
          showLogin('もう一度、合言葉を入れてください');
          throw new Error('unauthorized');
        }
        if (!res.ok) {
          throw new Error((data && data.error) || '通信に失敗しました');
        }
        return data;
      });
    });
  }

  // ---------------------------------------------------------------- 表示

  function showLogin(message) {
    state.token = '';
    localStorage.removeItem(TOKEN_KEY);
    $('#app').hidden = true;
    $('#login').hidden = false;
    $('#loginError').textContent = message || '';
    var pin = $('#pinInput');
    pin.value = '';
    setTimeout(function () { pin.focus(); }, 60);
  }

  function showApp() {
    $('#login').hidden = true;
    $('#app').hidden = false;
  }

  var toastTimer = null;
  function toast(text) {
    var el = $('#toast');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  function monthTitle(ym) {
    var m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
    if (!m) return ym || '';
    return Number(m[1]) + '年' + Number(m[2]) + '月';
  }

  function shiftMonth(ym, delta) {
    var m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
    if (!m) return ym;
    var index = Number(m[1]) * 12 + (Number(m[2]) - 1) + delta;
    var year = Math.floor(index / 12);
    var month = (index % 12) + 1;
    return year + '-' + String(month).padStart(2, '0');
  }

  function render() {
    var data = state.data;
    if (!data) return;
    state.ym = data.ym;
    $('#monthLabel').textContent = monthTitle(data.ym);
    $('#nextMonth').style.visibility = data.ym >= thisMonth() ? 'hidden' : 'visible';
    renderBalances();
    renderDetail();
    renderEntries();
    renderFixed();
    renderInputHint();
  }

  function thisMonth() {
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    return d.toISOString().slice(0, 7);
  }

  function renderBalances() {
    var calc = state.data.calc;
    var html = ['sho', 'moe'].map(function (key) {
      var p = calc.people[key];
      return '<div class="balance is-' + key + '">' +
        '<div class="balance-name"><span>' + personName(key) + '</span><span class="count">' + p.count + '件</span></div>' +
        '<div class="balance-value">' + fmt(p.remaining) + '<span class="unit">円</span></div>' +
        '<div class="balance-sub">枠 ' + fmt(p.allowance) + ' ／ 使用 ' + fmt(p.spent) + '</div>' +
      '</div>';
    }).join('');
    $('#balances').innerHTML = html;
  }

  function renderDetail() {
    var calc = state.data.calc;
    var head = '<div class="detail-row"><span class="k">給料 − 諸経費</span><span class="v">' +
      fmt((calc.salary || 0) - calc.fixedTotal) + '円 ／ お小遣い枠 各 ' + fmt(calc.allowance) + '円</span></div>';
    var html = ['sho', 'moe'].map(function (key) {
      var p = calc.people[key];
      return '<div class="detail-head is-' + key + '">' +
          '<span class="name">' + personName(key) + '</span>' +
          '<span class="remaining' + (p.remaining < 0 ? ' is-minus' : '') + '">残り ' + fmt(p.remaining) + '円</span>' +
        '</div>' +
        '<div class="detail-row"><span class="k">家計から出した（−）</span><span class="v">' + fmt(p.spent) + '円</span></div>' +
        '<div class="detail-row"><span class="k">立て替えた（＋）</span><span class="v">' + fmt(p.returned) + '円</span></div>';
    }).join('<div style="height:10px"></div>');
    $('#detail').innerHTML = head + '<div style="height:10px"></div>' + html;
  }

  function renderEntries() {
    var entries = state.data.entries || [];
    $('#entryCount').textContent = entries.length ? entries.length + '件' : '';
    if (!entries.length) {
      $('#entryList').innerHTML = '<div class="entry-list"><div class="empty">この月の記録はありません</div></div>';
      return;
    }
    var html = entries.map(function (e) {
      var d = String(e.entry_date || '').slice(5).replace('-', '/');
      var sign = e.amount < 0 ? '−' : '＋';
      return '<button class="entry" data-id="' + e.id + '">' +
        '<span class="who ' + e.person + '">' + personName(e.person) + '</span>' +
        '<span><span class="memo">' + escapeHtml(e.memo || (e.amount < 0 ? '家計から出した' : '立て替えた')) + '</span>' +
          '<span class="meta"> ' + d + (e.source === 'line' ? ' ・LINE' : '') + '</span></span>' +
        '<span class="amt ' + (e.amount < 0 ? 'minus' : 'plus') + '">' + sign + fmt(Math.abs(e.amount)) + '円</span>' +
      '</button>';
    }).join('');
    $('#entryList').innerHTML = '<div class="entry-list">' + html + '</div>';
  }

  function renderFixed() {
    var calc = state.data.calc;
    var fixed = state.data.fixedCosts || [];
    var salary = state.data.salary;

    var rows = fixed.map(function (f) {
      return '<div class="fixed-row" data-id="' + f.id + '">' +
        '<span class="label">' + escapeHtml(f.label) + '</span>' +
        '<span class="amt">' + fmt(f.amount) + '円</span>' +
        '<button class="del" data-del="' + f.id + '" aria-label="削除">×</button>' +
      '</div>';
    }).join('');
    $('#fixedList').innerHTML = rows || '<div class="empty">諸経費はまだありません</div>';

    $('#salaryInput').value = salary ? String(salary) : '';

    var note = calc.salarySet ? '' : '<div class="note">給料を入れると、お小遣い枠が決まります。</div>';
    $('#calcCard').innerHTML =
      '<div class="row"><span>給料</span><span class="v">' + (calc.salarySet ? fmt(calc.salary) + '円' : '未入力') + '</span></div>' +
      '<div class="row"><span>諸経費の合計</span><span class="v">' + fmt(calc.fixedTotal) + '円</span></div>' +
      '<div class="row"><span>給料 − 諸経費</span><span class="v">' + fmt((calc.salary || 0) - calc.fixedTotal) + '円</span></div>' +
      '<div class="row"><span>お小遣い枠（翔・萌 各10%）</span><span class="v">' + fmt(calc.allowance) + '円</span></div>' +
      note;
  }

  function renderInputHint() {
    var calc = state.data.calc;
    var p = calc.people[state.person];
    var label = state.sign < 0 ? '家計から出した分として、残高から引きます' : '立て替えた分として、残高に戻します';
    if (!calc.salarySet) {
      $('#inputHint').textContent = '今月の給料がまだ入っていません。' + personName(state.person) + 'の残りは ' + fmt(p.remaining) + '円です。';
    } else {
      $('#inputHint').textContent = personName(state.person) + 'の残り ' + fmt(p.remaining) + '円。' + label + '。';
    }
    $('#setupLink').hidden = !!calc.salarySet;
  }

  function escapeHtml(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // ---------------------------------------------------------------- 読み込み

  function load(ym) {
    var query = ym ? '?ym=' + encodeURIComponent(ym) : '';
    return api('/state' + query).then(function (data) {
      state.data = data;
      render();
    }).catch(function (error) {
      if (error.message !== 'unauthorized') toast(error.message);
    });
  }

  // ---------------------------------------------------------------- 入力タブ

  function setPerson(key) {
    state.person = key;
    $$('#personSeg .seg-btn').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-person') === key);
    });
    renderInputHint();
  }

  function setSign(value) {
    state.sign = value;
    $$('#signSeg .seg-btn').forEach(function (btn) {
      btn.classList.toggle('is-active', Number(btn.getAttribute('data-sign')) === value);
    });
    renderInputHint();
  }

  function submitEntry(event) {
    event.preventDefault();
    var amount = parseInt(String($('#amountInput').value).replace(/[^0-9]/g, ''), 10);
    var memo = $('#memoInput').value.trim();
    if (!amount) {
      $('#amountInput').focus();
      toast('金額を入れてください');
      return;
    }
    var body = {
      ym: state.ym,
      person: state.person,
      amount: amount * (state.sign < 0 ? -1 : 1),
      memo: memo
    };
    api('/entry', { method: 'POST', body: body }).then(function (data) {
      state.data = data;
      render();
      var p = data.calc.people[state.person];
      toast(personName(state.person) + ' 残り ' + fmt(p.remaining) + '円');
      $('#amountInput').value = '';
      $('#memoInput').value = '';
      $('#amountInput').focus();
    }).catch(function (error) {
      if (error.message !== 'unauthorized') toast(error.message);
    });
  }

  // ---------------------------------------------------------------- 記録の修正

  function openEdit(id) {
    var entry = (state.data.entries || []).filter(function (e) { return String(e.id) === String(id); })[0];
    if (!entry) return;
    state.editId = entry.id;
    state.editPerson = entry.person;
    state.editSign = entry.amount < 0 ? -1 : 1;
    $('#editAmount').value = String(Math.abs(entry.amount));
    $('#editMemo').value = entry.memo || '';
    $$('#editPersonSeg .seg-btn').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-person') === entry.person);
    });
    $$('#editSignSeg .seg-btn').forEach(function (btn) {
      btn.classList.toggle('is-active', Number(btn.getAttribute('data-sign')) === state.editSign);
    });
    $('#editSheet').hidden = false;
  }

  function closeEdit() {
    $('#editSheet').hidden = true;
    state.editId = null;
  }

  function saveEdit() {
    var amount = parseInt(String($('#editAmount').value).replace(/[^0-9]/g, ''), 10);
    if (!amount) { toast('金額を入れてください'); return; }
    var body = {
      ym: state.ym,
      person: state.editPerson,
      amount: amount * (state.editSign < 0 ? -1 : 1),
      memo: $('#editMemo').value.trim()
    };
    api('/entry/' + state.editId, { method: 'PATCH', body: body }).then(function (data) {
      state.data = data;
      render();
      closeEdit();
      toast('修正しました');
    }).catch(function (error) {
      if (error.message !== 'unauthorized') toast(error.message);
    });
  }

  function deleteEdit() {
    if (!confirm('この記録を削除しますか')) return;
    api('/entry/' + state.editId + '?ym=' + encodeURIComponent(state.ym), { method: 'DELETE' }).then(function (data) {
      state.data = data;
      render();
      closeEdit();
      toast('削除しました');
    }).catch(function (error) {
      if (error.message !== 'unauthorized') toast(error.message);
    });
  }

  // ---------------------------------------------------------------- 給料・諸経費

  function saveSalary(event) {
    event.preventDefault();
    var salary = parseInt(String($('#salaryInput').value).replace(/[^0-9]/g, ''), 10) || 0;
    api('/salary', { method: 'POST', body: { ym: state.ym, salary: salary } }).then(function (data) {
      state.data = data;
      render();
      toast('給料を保存しました');
    }).catch(function (error) {
      if (error.message !== 'unauthorized') toast(error.message);
    });
  }

  function submitFixed(event) {
    event.preventDefault();
    var label = $('#fixedLabel').value.trim();
    var amount = parseInt(String($('#fixedAmount').value).replace(/[^0-9]/g, ''), 10) || 0;
    if (!label) { $('#fixedLabel').focus(); toast('項目名を入れてください'); return; }
    var wasEditing = !!state.editingFixedId;
    var request = wasEditing
      ? api('/fixed/' + state.editingFixedId, { method: 'PATCH', body: { ym: state.ym, label: label, amount: amount } })
      : api('/fixed', { method: 'POST', body: { ym: state.ym, label: label, amount: amount } });
    request.then(function (data) {
      state.data = data;
      render();
      resetFixedForm();
      toast(wasEditing ? '更新しました' : '追加しました');
    }).catch(function (error) {
      if (error.message !== 'unauthorized') toast(error.message);
    });
  }

  function resetFixedForm() {
    state.editingFixedId = null;
    $('#fixedLabel').value = '';
    $('#fixedAmount').value = '';
    $('#fixedForm').querySelector('button[type="submit"]').textContent = '追加';
  }

  function startEditFixed(id) {
    var item = (state.data.fixedCosts || []).filter(function (f) { return f.id === id; })[0];
    if (!item) return;
    state.editingFixedId = id;
    $('#fixedLabel').value = item.label;
    $('#fixedAmount').value = String(item.amount);
    $('#fixedForm').querySelector('button[type="submit"]').textContent = '更新';
    $('#fixedLabel').focus();
  }

  function deleteFixed(id) {
    if (!confirm('この項目を削除しますか')) return;
    api('/fixed/' + id + '?ym=' + encodeURIComponent(state.ym), { method: 'DELETE' }).then(function (data) {
      state.data = data;
      render();
    }).catch(function (error) {
      if (error.message !== 'unauthorized') toast(error.message);
    });
  }

  function copyFixed() {
    var from = shiftMonth(state.ym, -1);
    api('/fixed/copy', { method: 'POST', body: { from: from, to: state.ym } }).then(function (data) {
      state.data = data;
      render();
      toast(monthTitle(from) + 'から' + data.added + '件を引き継ぎました');
    }).catch(function (error) {
      if (error.message !== 'unauthorized') toast(error.message);
    });
  }

  // ---------------------------------------------------------------- PIN

  function changePin() {
    var a = $('#newPin').value.trim();
    var b = $('#newPin2').value.trim();
    if (!/^[0-9]{4,12}$/.test(a)) { toast('4〜12桁の数字で入れてください'); return; }
    if (a !== b) { toast('2つの入力が違います'); return; }
    api('/pin', { method: 'POST', body: { newPin: a } }).then(function (data) {
      if (data && data.token) {
        state.token = data.token;
        localStorage.setItem(TOKEN_KEY, data.token);
      }
      closePin();
      toast('合言葉を変更しました');
    }).catch(function (error) {
      if (error.message !== 'unauthorized') toast(error.message);
    });
  }

  function openPin() {
    $('#newPin').value = '';
    $('#newPin2').value = '';
    $('#pinSheet').hidden = false;
  }
  function closePin() { $('#pinSheet').hidden = true; }

  function logout() {
    api('/logout', { method: 'POST' }).catch(function () {});
    closePin();
    showLogin('ログアウトしました');
  }

  // ---------------------------------------------------------------- イベント

  function switchTab(tab) {
    state.tab = tab;
    $$('#tabs .tab').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-tab') === tab);
    });
    $$('.pane').forEach(function (pane) {
      pane.classList.toggle('is-active', pane.id === 'pane-' + tab);
    });
  }

  function bind() {
    $('#loginForm').addEventListener('submit', function (event) {
      event.preventDefault();
      var pin = $('#pinInput').value.trim();
      if (!/^[0-9]{4,12}$/.test(pin)) {
        $('#loginError').textContent = '数字4〜12桁で入れてください';
        return;
      }
      var button = $('#loginForm').querySelector('button');
      button.disabled = true;
      $('#loginError').textContent = '';
      api('/login', { method: 'POST', body: { pin: pin } }).then(function (data) {
        state.token = data.token;
        localStorage.setItem(TOKEN_KEY, data.token);
        showApp();
        return load();
      }).catch(function (error) {
        $('#loginError').textContent = error.message === 'unauthorized' ? 'PINが違います' : error.message;
      }).then(function () {
        button.disabled = false;
      });
    });

    $('#tabs').addEventListener('click', function (event) {
      var btn = event.target.closest('.tab');
      if (btn) switchTab(btn.getAttribute('data-tab'));
    });

    $('#personSeg').addEventListener('click', function (event) {
      var btn = event.target.closest('.seg-btn');
      if (btn) setPerson(btn.getAttribute('data-person'));
    });
    $('#signSeg').addEventListener('click', function (event) {
      var btn = event.target.closest('.seg-btn');
      if (btn) setSign(Number(btn.getAttribute('data-sign')));
    });

    $('#entryForm').addEventListener('submit', submitEntry);
    $('#salaryForm').addEventListener('submit', saveSalary);
    $('#fixedForm').addEventListener('submit', submitFixed);
    $('#copyFixed').addEventListener('click', copyFixed);
    $('#setupLink').addEventListener('click', function () {
      switchTab('fixed');
      $('#salaryInput').focus();
    });

    $('#entryList').addEventListener('click', function (event) {
      var btn = event.target.closest('.entry');
      if (btn) openEdit(btn.getAttribute('data-id'));
    });
    $('#fixedList').addEventListener('click', function (event) {
      var del = event.target.closest('[data-del]');
      if (del) { deleteFixed(del.getAttribute('data-del')); return; }
      var row = event.target.closest('.fixed-row');
      if (row) startEditFixed(row.getAttribute('data-id'));
    });

    $('#editClose').addEventListener('click', closeEdit);
    $('#editSave').addEventListener('click', saveEdit);
    $('#editDelete').addEventListener('click', deleteEdit);
    $('#editPersonSeg').addEventListener('click', function (event) {
      var btn = event.target.closest('.seg-btn');
      if (!btn) return;
      state.editPerson = btn.getAttribute('data-person');
      $$('#editPersonSeg .seg-btn').forEach(function (b) {
        b.classList.toggle('is-active', b === btn);
      });
    });
    $('#editSignSeg').addEventListener('click', function (event) {
      var btn = event.target.closest('.seg-btn');
      if (!btn) return;
      state.editSign = Number(btn.getAttribute('data-sign'));
      $$('#editSignSeg .seg-btn').forEach(function (b) {
        b.classList.toggle('is-active', b === btn);
      });
    });

    $('#pinBtn').addEventListener('click', openPin);
    $('#pinClose').addEventListener('click', closePin);
    $('#pinSave').addEventListener('click', changePin);
    $('#logoutBtn').addEventListener('click', logout);

    $('#prevMonth').addEventListener('click', function () {
      load(shiftMonth(state.ym || thisMonth(), -1));
    });
    $('#nextMonth').addEventListener('click', function () {
      var next = shiftMonth(state.ym || thisMonth(), 1);
      if (next > thisMonth()) return;
      load(next);
    });
    $('#monthLabel').addEventListener('click', function () { load(thisMonth()); });

    if (window.matchMedia('(display-mode: standalone)').matches) {
      document.documentElement.classList.add('standalone');
    }
  }

  function boot() {
    if (!state.token) { showLogin(); return; }
    api('/state').then(function (data) {
      state.data = data;
      showApp();
      render();
    }).catch(function (error) {
      if (error.message !== 'unauthorized') {
        showLogin('つながりませんでした。もう一度お試しください。');
      }
    });
  }

  bind();
  boot();
})();
