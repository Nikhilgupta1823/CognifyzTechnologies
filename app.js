/* ==========
   Simple SPA with:
   1) Complex form validation (password strength)
   2) Dynamic DOM manipulation (live preview, todo list)
   3) Client-side routing (hash-based) with a protected route
========== */

// ------------- Tiny helpers
const $ = (sel, root=document) => root.querySelector(sel);
const $$ = (sel, root=document) => Array.from(root.querySelectorAll(sel));
const store = {
  get key(){ return 'formlab-user'; },
  save(user){ localStorage.setItem(this.key, JSON.stringify(user)); },
  load(){ try { return JSON.parse(localStorage.getItem(this.key) || 'null'); } catch { return null; } },
  clear(){ localStorage.removeItem(this.key); }
};
const themeStore = {
  key: 'formlab-theme',
  save(v){ localStorage.setItem(this.key, v); },
  load(){ return localStorage.getItem(this.key); }
};

// ------------- Router
const routes = {
  '#/register': 'route-register',
  '#/dashboard': 'route-dashboard',
  '#/settings': 'route-settings'
};
function guard(path){
  const user = store.load();
  const protectedPaths = ['#/dashboard', '#/settings'];
  if (protectedPaths.includes(path) && !user) return '#/register';
  return path;
}
function renderRoute(hash){
  const path = guard(hash) || '#/register';
  let id = routes[path];
  if (!id) id = 'route-404';
  $$('.route').forEach(s => s.classList.remove('active'));
  $(`#${id}`)?.classList.add('active');

  // update nav + logout button
  const user = store.load();
  $('#logoutBtn').classList.toggle('d-none', !user);

  // hydrate views
  if (id === 'route-dashboard') hydrateDashboard();
  if (id === 'route-settings') hydrateSettings();
}
window.addEventListener('hashchange', () => renderRoute(location.hash));
window.addEventListener('DOMContentLoaded', () => {
  // Theme
  const savedTheme = themeStore.load();
  if (savedTheme === 'light') document.documentElement.setAttribute('data-theme','light');

  // default route
  if (!location.hash) location.hash = store.load() ? '#/dashboard' : '#/register';
  renderRoute(location.hash);

  // logout
  $('#logoutBtn').addEventListener('click', () => {
    store.clear();
    location.hash = '#/register';
  });

  // register form logic
  initRegisterForm();

  // todo interactions
  initTodos();

  // settings interactions
  initSettings();
});

// ------------- Password strength + form validation
function strength(password){
  // rules
  const rules = {
    len: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    num: /\d/.test(password),
    sym: /[^A-Za-z0-9]/.test(password)
  };
  const passed = Object.values(rules).filter(Boolean).length;

  // score out of 4.5-ish (length + 4 rules)
  let score = 0;
  if (rules.len) score += 1;
  if (rules.upper) score += .9;
  if (rules.lower) score += .9;
  if (rules.num) score += .9;
  if (rules.sym) score += .9;

  // label + color bucket
  let label = 'Too weak', cls='bg-weak';
  if (score >= 2.5) { label='Fair'; cls='bg-fair'; }
  if (score >= 3.4) { label='Good'; cls='bg-good'; }
  if (score >= 4.2) { label='Strong'; cls='bg-strong'; }

  return { rules, score: Math.min(score, 4.6), label, cls };
}

function initRegisterForm(){
  const form = $('#registerForm');
  const name = $('#name');
  const email = $('#email');
  const pw = $('#password');
  const confirm = $('#confirm');
  const terms = $('#terms');

  const pwBar = $('#pwBar');
  const pwLabel = $('#pwStrengthLabel');
  const tips = $('#pwTips');

  const ruleIds = {
    len: $('#rule-len'),
    upper: $('#rule-upper'),
    lower: $('#rule-lower'),
    num: $('#rule-num'),
    sym: $('#rule-sym')
  };

  // live preview
  name.addEventListener('input', () => {
    $('#prevName').textContent = name.value || 'Your name';
    $('#avatar').textContent = initials(name.value || '?');
  });
  email.addEventListener('input', () => $('#prevEmail').textContent = email.value || 'you@example.com');

  // show/hide password
  $('#togglePw').addEventListener('click', () => {
    const next = pw.type === 'password' ? 'text' : 'password';
    pw.type = next;
    $('#togglePw').innerHTML = next === 'text' ? '<i class="bi bi-eye-slash"></i>' : '<i class="bi bi-eye"></i>';
  });

  // realtime strength meter
  pw.addEventListener('input', () => {
    const s = strength(pw.value);
    // meter
    const pct = Math.round((s.score / 4.6) * 100);
    pwBar.className = 'progress-bar ' + s.cls;
    pwBar.style.width = pct + '%';
    pwLabel.className = 'badge ' + (s.cls.replace('bg-','bg-'));
    pwLabel.textContent = s.label;

    // rules checklist
    Object.entries(s.rules).forEach(([key,val]) => {
      const li = ruleIds[key];
      li.innerHTML = (val ? '<i class="bi bi-check-circle text-success"></i>' : '<i class="bi bi-x-circle text-danger"></i>') + li.textContent.replace(/^.*?\s/, ' ');
    });

    // suggestions
    tips.innerHTML = suggestPasswordTips(s.rules).map(t => `• ${t}`).join('<br>');
  });

  // confirm match live
  const matchCheck = () => {
    if (!confirm.value) return;
    if (confirm.value !== pw.value) {
      confirm.classList.add('is-invalid');
    } else {
      confirm.classList.remove('is-invalid');
    }
  };
  confirm.addEventListener('input', matchCheck);
  pw.addEventListener('input', matchCheck);

  // submit
  form.addEventListener('submit', (e) => {
    e.preventDefault();

    // built-in checks
    let ok = true;
    if (!name.value.trim() || name.value.trim().length < 3){ name.classList.add('is-invalid'); ok=false; } else name.classList.remove('is-invalid');
    if (!/^\S+@\S+\.\S+$/.test(email.value)){ email.classList.add('is-invalid'); ok=false; } else email.classList.remove('is-invalid');

    const s = strength(pw.value);
    const allRulesPass = Object.values(s.rules).every(Boolean);
    if (!allRulesPass){ pw.classList.add('is-invalid'); ok=false; } else pw.classList.remove('is-invalid');

    if (confirm.value !== pw.value){ confirm.classList.add('is-invalid'); ok=false; } else confirm.classList.remove('is-invalid');

    if (!terms.checked){ terms.classList.add('is-invalid'); ok=false; } else terms.classList.remove('is-invalid');

    if (!ok) return;

    const user = { name: name.value.trim(), email: email.value.trim() };
    store.save(user);
    // Navigate to dashboard
    location.hash = '#/dashboard';
  });
}

function suggestPasswordTips(rules){
  const tips = [];
  if (!rules.len) tips.push('Add more characters (8+).');
  if (!rules.upper) tips.push('Include an uppercase letter.');
  if (!rules.lower) tips.push('Include a lowercase letter.');
  if (!rules.num) tips.push('Include a number.');
  if (!rules.sym) tips.push('Include a symbol like !@#$%');
  return tips;
}

function initials(name){
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0,2).map(p => p[0]?.toUpperCase() || '').join('') || '?';
}

// ------------- Dashboard hydration + dynamic list
let todos = JSON.parse(localStorage.getItem('formlab-todos') || '[]');

function hydrateDashboard(){
  const user = store.load();
  if (!user) return;

  $('#dashName').textContent = `Welcome, ${user.name.split(' ')[0]}!`;
  $('#dashEmail').textContent = user.email;
  $('#dashAvatar').textContent = initials(user.name);

  renderTodos();
}

function initTodos(){
  const form = $('#todoForm');
  const input = $('#todoInput');
  const list = $('#todoList');
  const search = $('#todoSearch');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    todos.push({ id: crypto.randomUUID(), text, done: false });
    input.value = '';
    persistTodos();
    renderTodos();
  });

  // delegate interactions
  list.addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    const id = li.dataset.id;

    if (e.target.matches('.toggle') || e.target.closest('.toggle')){
      const t = todos.find(t => t.id === id);
      t.done = !t.done;
      persistTodos(); renderTodos();
    }
    if (e.target.matches('.delete') || e.target.closest('.delete')){
      todos = todos.filter(t => t.id !== id);
      persistTodos(); renderTodos();
    }
    if (e.target.matches('.edit') || e.target.closest('.edit')){
      startEdit(li, id);
    }
  });

  // filter
  search.addEventListener('input', () => renderTodos(search.value.trim().toLowerCase()));
}

function startEdit(li, id){
  const t = todos.find(t => t.id === id);
  const textEl = li.querySelector('.todo-text');
  const old = t.text;
  textEl.innerHTML = `<input class="form-control form-control-sm" value="${escapeHtml(old)}">`;
  const input = textEl.querySelector('input');
  input.focus();
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter'){
      const val = input.value.trim();
      t.text = val || old;
      persistTodos(); renderTodos();
    }
    if (e.key === 'Escape'){ renderTodos(); }
  });
  input.addEventListener('blur', () => { t.text = input.value.trim() || old; persistTodos(); renderTodos(); });
}

function renderTodos(filter=''){
  const list = $('#todoList');
  const filtered = todos.filter(t => t.text.toLowerCase().includes(filter));
  list.innerHTML = '';

  filtered.forEach(t => {
    const li = document.createElement('li');
    li.className = 'list-group-item';
    li.dataset.id = t.id;
    li.innerHTML = `
      <button class="btn btn-sm ${t.done ? 'btn-success' : 'btn-outline-success'} toggle"><i class="bi ${t.done ? 'bi-check2' : 'bi-circle'}"></i></button>
      <span class="todo-text ${t.done ? 'done' : ''}">${escapeHtml(t.text)}</span>
      <div class="btn-group">
        <button class="btn btn-sm btn-outline-warning edit"><i class="bi bi-pencil"></i></button>
        <button class="btn btn-sm btn-outline-danger delete"><i class="bi bi-trash"></i></button>
      </div>
    `;
    list.appendChild(li);
  });

  // stats
  $('#todoCount').textContent = todos.length;
  $('#todoDoneCount').textContent = todos.filter(t => t.done).length;
}

function persistTodos(){ localStorage.setItem('formlab-todos', JSON.stringify(todos)); }

function escapeHtml(s){ return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c])); }

// ------------- Settings
function hydrateSettings(){
  const user = store.load();
  if (!user) return;
  $('#updName').value = user.name;
  $('#updEmail').value = user.email;
}

function initSettings(){
  $('#themeToggle').addEventListener('click', () => {
    const light = document.documentElement.getAttribute('data-theme') === 'light';
    if (light) {
      document.documentElement.removeAttribute('data-theme');
      themeStore.save('dark');
    } else {
      document.documentElement.setAttribute('data-theme','light');
      themeStore.save('light');
    }
  });

  $('#updateForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const user = store.load(); if (!user) return;
    const name = $('#updName').value.trim();
    const email = $('#updEmail').value.trim();
    if (name) user.name = name;
    if (/^\S+@\S+\.\S+$/.test(email)) user.email = email;
    store.save(user);
    $('#saveToast').classList.remove('d-none');
    setTimeout(()=>$('#saveToast').classList.add('d-none'), 1200);
    hydrateDashboard(); // reflect updates if user switches back
  });
}
