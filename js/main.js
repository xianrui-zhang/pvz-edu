/* ============================================
 * main.js — 界面导航 / 配置 / 题库管理 / 统计 / 结算
 * ============================================ */
'use strict';

// ---------------- 屏幕切换 ----------------
const $ = sel => document.querySelector(sel);
const $$ = sel => [...document.querySelectorAll(sel)];

function show(id) {
  $$('.screen').forEach(s => s.classList.add('hidden'));
  $('#screen-' + id).classList.remove('hidden');
}

// 通用导航按钮
$$('[data-nav]').forEach(b => b.onclick = () => {
  show(b.dataset.nav);
  if (b.dataset.nav === 'stats') renderStats();
  if (b.dataset.nav === 'bank') renderBankInfo();
});

// ---------------- 全屏切换 ----------------
function toggleFullscreen() {
  if (document.fullscreenElement) {
    document.exitFullscreen();
  } else {
    (document.documentElement.requestFullscreen && document.documentElement.requestFullscreen() || Promise.resolve()).catch(() => {});
  }
}
window.toggleFullscreen = toggleFullscreen;
document.addEventListener('fullscreenchange', () => {
  $$('.fs-btn').forEach(b => b.textContent = document.fullscreenElement ? '⛶ 取消全屏' : '⛶ 全屏');
  setTimeout(() => { if (window.gameInstance) gameInstance._fitScale(); }, 60);
});
$$('.fs-btn').forEach(b => b.onclick = toggleFullscreen);

// ---------------- 分段选择器 ----------------
function segInit(id, onChange) {
  const box = $(id);
  box.querySelectorAll('button').forEach(b => b.onclick = () => {
    box.querySelectorAll('button').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    if (onChange) onChange(b.dataset.v);
  });
}
const segVal = id => $(id).querySelector('.active').dataset.v;

// ---------------- 配置页 ----------------
const CFG = {
  subject: 'pinyin', mode: 'solo', grade: 4,
  zspeed: 1, ppower: 1, answer: 'choice', duration: 180,
};

segInit('#cfg-subject', v => { CFG.subject = v; });
segInit('#cfg-mode', v => {
  CFG.mode = v;
  $('#mode-hint').textContent = v === 'solo'
    ? '单人生存：答题种植物、答对强化攻击，守住 5 行草坪！'
    : '双人对战：左屏玩家1（植物方）、右屏玩家2（僵尸方），同题竞速，快者获得战场优势！';
  $('#row-answer').style.display = v === 'solo' && CFG.subject === 'english' ? '' : 'none';
});
segInit('#cfg-grade', v => { CFG.grade = +v; });
segInit('#cfg-zspeed', v => { CFG.zspeed = +v; });
segInit('#cfg-ppower', v => { CFG.ppower = +v; });
segInit('#cfg-answer', v => { CFG.answer = v; });
segInit('#cfg-duration', v => { CFG.duration = +v; });

// 科目切换时联动显示
$('#cfg-subject').addEventListener('click', () => {
  $('#row-answer').style.display = CFG.mode === 'solo' && CFG.subject === 'english' ? '' : 'none';
});

$('#btn-start').onclick = () => startGame();

// 等待本地数据加载完成，但最多等待 ms 毫秒（极端环境下 IndexedDB 卡住也不影响开局）
function withTimeout(promise, ms) {
  if (!promise || typeof promise.then !== 'function') return Promise.resolve();
  return Promise.race([
    promise.catch(() => null),
    new Promise(resolve => setTimeout(resolve, ms)),
  ]);
}

let _starting = false;
async function startGame() {
  if (_starting) return;
  _starting = true;
  try {
    // 确保本地数据（IndexedDB 题库/统计）加载完成后再开局（最长等待 800ms，避免异常环境卡住）
    await Promise.all([
      withTimeout(QuestionEngine.ready, 800),
      withTimeout(StatStore.whenReady && StatStore.whenReady(), 800),
    ]);
  } catch (e) { console.warn('本地数据初始化等待失败（继续开局）', e); }
  _starting = false;
  show('game');
  const opts = {
    mode: CFG.mode, subject: CFG.subject, grade: CFG.grade,
    zombieSpeedMul: CFG.zspeed, plantPowerMul: CFG.ppower,
    answerMode: CFG.answer, duration: CFG.duration,
    onFinish: showResult,
    onQuit: () => show('menu'),
  };
  gameInstance = new EduGame($('#game-root'), opts);
}
let gameInstance = null;

// ---------------- 结算报告 ----------------
function showResult(rep) {
  show('result');
  const box = $('#result-body');
  const winText = rep.mode === 'battle'
    ? (rep.win === 'p1' ? '🛡 玩家1（植物方）获胜！基地守住了！' : '🧟 玩家2（僵尸方）获胜！攻陷了基地！')
    : (rep.win ? '🎉 挑战成功！你守住了草坪！' : '😢 僵尸吃掉了你的脑子…再试一次！');
  const subjName = { pinyin: '拼音', english: '英语', math: '数学' }[rep.subject];

  let html = `<h2>📋 对局报告</h2>
    <p style="font-size:22px;margin:10px 0;"><b>${winText}</b></p>
    <p>科目：${subjName} · 年级难度：${rep.grade} · 时长：${Math.floor(rep.duration / 60)} 分 ${rep.duration % 60} 秒 · 击杀僵尸：${rep.kills}</p>`;

  if (rep.mode === 'battle' && rep.battle) {
    const b = rep.battle;
    html += `<table class="stat-table"><tr><th></th><th>玩家1 · 植物方</th><th>玩家2 · 僵尸方</th></tr>
      <tr><td><b>得分</b></td><td>${b.p1.score}</td><td>${b.p2.score}</td></tr>
      <tr><td><b>答题数</b></td><td>${b.p1.total}</td><td>${b.p2.total}</td></tr>
      <tr><td><b>正确率</b></td><td>${b.p1.acc}%</td><td>${b.p2.acc}%</td></tr>
      <tr><td><b>平均答题速度</b></td><td>${b.p1.avgT} 秒</td><td>${b.p2.avgT} 秒</td></tr>
      <tr><td><b>召唤单位</b></td><td>${b.p1.summons} 个植物</td><td>${b.p2.summons} 个僵尸</td></tr>
      <tr><td><b>基地剩余血量</b></td><td colspan="2">${b.baseHp} / 5</td></tr></table>`;
    html += `<p class="cfg-hint">速度更快的一方：${(b.p1.avgT && (!b.p2.avgT || b.p1.avgT <= b.p2.avgT)) ? '玩家1' : '玩家2'}（平均答题用时更短，获得的战场优势次数更多）</p>`;
  } else {
    html += `<p style="margin-top:12px;font-size:18px;">答题统计：共 <b>${rep.questions.total}</b> 题，正确 <b>${rep.questions.right}</b> 题，正确率 <span class="acc-big">${rep.questions.acc}%</span></p>`;
  }

  html += `<div class="btn-row">
    <button class="mbtn big" id="btn-again">🔄 再来一局</button>
    <button class="mbtn ghost" id="btn-home">🏠 返回主页</button>
  </div>`;
  box.innerHTML = html;
  $('#btn-again').onclick = () => startGame();
  $('#btn-home').onclick = () => show('menu');
}

// ---------------- 题库管理 ----------------
let bankSubject = 'pinyin';
segInit('#bank-subject', v => { bankSubject = v; renderBankInfo(); });

function renderBankInfo() {
  const c = QuestionEngine.customCount();
  const names = { pinyin: '拼音', english: '英语', math: '数学' };
  $('#bank-count').textContent =
    `当前自定义题量：拼音 ${c.pinyin} 条 · 英语 ${c.english} 条 · 数学 ${c.math} 条`;
  const t = BANK_TEMPLATE[bankSubject];
  $('#bank-template').textContent =
    `${t.desc}\n示例：\n` + JSON.stringify(t.example, null, 2);
}

$('#btn-bank-import').onclick = () => {
  try {
    const raw = $('#bank-text').value.trim();
    if (!raw) return alert('请先选择 JSON 文件或粘贴题库内容');
    const data = JSON.parse(raw);
    const n = QuestionEngine.importBank(bankSubject, data);
    alert(`✅ 导入成功！${names()[bankSubject]}题库新增 ${n} 条`);
    $('#bank-text').value = '';
    renderBankInfo();
  } catch (e) {
    alert('❌ 导入失败：' + e.message);
  }
};
function names() { return { pinyin: '拼音', english: '英语', math: '数学' }; }

$('#btn-bank-clear').onclick = () => {
  if (confirm('确定清空' + names()[bankSubject] + '的自定义题库吗？')) {
    QuestionEngine.clearCustom(bankSubject);
    renderBankInfo();
  }
};

$('#bank-file').onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => { $('#bank-text').value = reader.result; };
  reader.readAsText(f, 'utf-8');
};

// ---------------- 学习统计 ----------------
const escHtml = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const SUBJECT_NAME = { pinyin: '拼音', english: '英语', math: '数学' };
const fmtTime = ts => {
  const d = new Date(ts);
  return (d.getMonth() + 1) + '/' + d.getDate() + ' ' +
    String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
};
const accColor = a => a >= 80 ? '#2e7d32' : (a >= 60 ? '#ef6c00' : '#c62828');

async function renderStats() {
  const box = $('#stats-body');
  box.innerHTML = '<h2>📊 学习统计</h2><p style="margin:16px 0;color:#888;">正在读取本地数据…</p>';
  if (StatStore.whenReady) { try { await withTimeout(StatStore.whenReady(), 1500); } catch (e) {} }
  const rep = StatStore.report();
  if (!rep.total) {
    box.innerHTML = `<h2>📊 学习统计</h2>
      <p style="margin:16px 0;color:#888;">还没有答题记录，快去玩一局吧！</p>
      <p class="cfg-hint">答题数据会保存在本机浏览器中，累计计入这里。</p>
      <div class="btn-row"><button class="mbtn ghost" data-nav2="menu">返回</button></div>`;
    bindBack(box); return;
  }

  let html = `<h2>📊 学习统计</h2>
    <div class="stat-cards">
      <div class="stat-card"><div class="sc-val">${rep.total}</div><div class="sc-lab">累计答题</div></div>
      <div class="stat-card"><div class="sc-val" style="color:${accColor(rep.acc)}">${rep.acc}%</div><div class="sc-lab">总正确率</div></div>
      <div class="stat-card"><div class="sc-val">${rep.today.total}</div><div class="sc-lab">今日答题${rep.today.total ? '（' + rep.today.acc + '%）' : ''}</div></div>
      <div class="stat-card"><div class="sc-val">${rep.avgT}s</div><div class="sc-lab">平均用时</div></div>
      <div class="stat-card"><div class="sc-val">${rep.streakDays}</div><div class="sc-lab">连续学习天数</div></div>
    </div>`;

  // 分科目累计
  html += `<h3 class="stat-h">📚 分科目累计</h3><div class="subj-grid">`;
  Object.keys(SUBJECT_NAME).forEach(s => {
    const v = rep.bySubject[s];
    html += `<div class="subj-card">
      <div class="sj-head"><b>${SUBJECT_NAME[s]}</b><span>${v.total ? v.acc + '%' : '暂无数据'}</span></div>
      <div class="bar"><i style="width:${v.total ? v.acc : 0}%;background:${accColor(v.acc)}"></i></div>
      <div class="sj-sub">答题 ${v.total} 次${v.total ? ' · 正确 ' + v.right + ' 次 · 平均 ' + v.avgT + ' 秒' : ''}</div>
    </div>`;
  });
  html += `</div>`;

  // 近 7 天趋势
  const maxDay = Math.max(1, ...rep.days.map(d => d.total));
  html += `<h3 class="stat-h">📅 近 7 天答题</h3><div class="week-chart">`;
  rep.days.forEach(d => {
    const h = d.total ? Math.max(8, Math.round(d.total / maxDay * 64)) : 2;
    html += `<div class="wc-col" title="${d.key}：${d.total} 题${d.total ? '，正确率 ' + d.acc + '%' : ''}">
      <div class="wc-num">${d.total || ''}</div>
      <div class="wc-bar" style="height:${h}px;background:${d.total ? accColor(d.acc) : '#e0e0e0'}"></div>
      <div class="wc-lab">${d.label}</div>
    </div>`;
  });
  html += `</div>`;

  // 薄弱知识点
  if (rep.weak.length) {
    html += `<p style="margin-top:14px;"><b>⚠️ 薄弱知识点（正确率 &lt; 70%）：</b></p><div>${rep.weak.map(w => `<span class="weak-tag">${escHtml(w.kp)}（${w.acc}%，${w.total} 题）</span>`).join('')}</div>`;
  } else {
    html += `<p style="margin-top:14px;">✅ 暂无明显薄弱知识点，继续加油！</p>`;
  }

  // 模式 / 年级累计
  html += `<h3 class="stat-h">🎮 模式与年级累计</h3>
    <p class="cfg-hint" style="font-size:14px;color:#555;">单人生存：答题 <b>${rep.byMode.solo.total}</b> 次，正确率 ${rep.byMode.solo.total ? rep.byMode.solo.acc + '%' : '-'} · 双人对战：答题 <b>${rep.byMode.battle.total}</b> 次，正确率 ${rep.byMode.battle.total ? rep.byMode.battle.acc + '%' : '-'}</p>`;
  if (rep.grades.length) {
    html += `<p class="cfg-hint" style="font-size:14px;color:#555;">${rep.grades.map(g => `年级 ${g.grade}：${g.total} 题（${g.acc}%）`).join(' · ')}</p>`;
  }

  // 知识点明细
  html += `<h3 class="stat-h">📖 知识点明细</h3>
    <div class="table-scroll"><table class="stat-table"><tr><th>知识点</th><th>答题数</th><th>正确率</th><th>平均用时</th></tr>`;
  rep.kps.forEach(k => {
    html += `<tr><td>${escHtml(k.kp)}</td><td>${k.total}</td><td style="color:${accColor(k.acc)};font-weight:bold;">${k.acc}%</td><td>${k.avgT} 秒</td></tr>`;
  });
  html += `</table></div>`;

  // 最近答题记录
  html += `<h3 class="stat-h">🕘 最近答题记录（展示最近 30 条）</h3><div class="recent-list">`;
  rep.recent.forEach(r => {
    html += `<div class="recent-item" title="${escHtml(r.text || '')}">
      <span class="ri-time">${fmtTime(r.time)}</span>
      <span class="ri-subj">${SUBJECT_NAME[r.subject] || escHtml(r.subject)}</span>
      <span class="ri-kp">${escHtml(r.kp)}</span>
      <span class="ri-res ${r.correct ? 'ok' : 'no'}">${r.correct ? '✅' : '❌'}</span>
      <span class="ri-t">${r.t}秒</span>
      <span class="ri-mode">${r.mode === 'battle' ? '对战' : '单人'}</span>
    </div>`;
  });
  html += `</div>`;

  html += `<div class="btn-row">
    <button class="mbtn ghost" id="btn-stats-clear">🗑 清空统计数据</button>
    <button class="mbtn ghost" data-nav2="menu">返回</button></div>`;
  box.innerHTML = html;
  bindBack(box);
  $('#btn-stats-clear').onclick = async () => {
    if (confirm('确定清空所有学习统计数据吗？')) { await StatStore.clear(); renderStats(); }
  };
}
function bindBack(box) {
  box.querySelectorAll('[data-nav2]').forEach(b => b.onclick = () => show(b.dataset.nav2));
}

// ---------------- 初始化 ----------------
renderBankInfo();
if (QuestionEngine.ready) QuestionEngine.ready.then(() => renderBankInfo()).catch(() => {});
show('menu');
