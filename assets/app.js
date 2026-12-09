/* DAV MOU dashboard — data loading, cross-filtering, charts and table. */
(() => {
  'use strict';

  // ---------- Tokens (mirror assets/style.css) ----------
  const T = {
    ink: '#191919',
    ink2: '#666666',
    grid: '#e7e7e7',
    axis: '#c2c2c2',
    navy: '#0e3d7e',
    gold: '#f2a600',
    s1: '#257de0',
    empty: '#e4e8ee',
    font: 'Roboto, system-ui, -apple-system, "Segoe UI", sans-serif',
  };

  // Categorical colors follow the entity in a fixed order (validated palette, slots 1-5).
  const PARTNER_ORDER = [
    'Cơ sở giáo dục/Nghiên cứu',
    'Doanh nghiệp/Tổ chức',
    'Bộ Ngoại giao',
    'Cơ quan đại diện',
    'Chính phủ',
    'Chưa xác định',
  ];
  const PARTNER_COLOR = {
    'Cơ sở giáo dục/Nghiên cứu': '#257de0',
    'Doanh nghiệp/Tổ chức': '#f47230',
    'Bộ Ngoại giao': '#00b894',
    'Cơ quan đại diện': '#f2a600',
    'Chính phủ': '#ee7fac',
    'Chưa xác định': '#b8bec7',
  };
  const PARTNER_SHORT = {
    'Cơ sở giáo dục/Nghiên cứu': 'Giáo dục / Nghiên cứu',
    'Doanh nghiệp/Tổ chức': 'Doanh nghiệp / Tổ chức',
  };
  const REGION_ORDER = ['Châu Á', 'Châu Âu', 'Châu Mỹ', 'Châu Đại Dương', 'Châu Phi', 'Tổ chức quốc tế', 'Trong nước', 'Chưa xác định'];
  const TERM_ORDER = ['Dưới 3 năm', '3 năm', '4–5 năm', 'Trên 5 năm', 'Không thời hạn', 'Chưa xác định'];

  // Sequential (ordinal) blue ramp for the map, light -> dark.
  const MAP_PIECES = [
    { min: 7, label: '7+', color: '#0e3d7e' },
    { min: 5, max: 6, label: '5–6', color: '#1757ac' },
    { min: 3, max: 4, label: '3–4', color: '#2370cd' },
    { min: 2, max: 2, label: '2', color: '#338ced' },
    { min: 1, max: 1, label: '1', color: '#84b9f3' },
  ];
  // Territories too small (or absent) on the base map get a dot.
  const TINY = {
    Taiwan: [121.0, 23.7],
    Singapore: [103.82, 1.35],
    Malta: [14.4, 35.9],
    Dominica: [-61.37, 15.41],
  };

  const fmt = new Intl.NumberFormat('vi-VN');
  const collator = new Intl.Collator('vi');
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

  // ---------- State ----------
  const state = {
    type: '',
    region: '',
    country: '',
    from: null,
    to: null,
    q: '',
    sort: { key: 'date', dir: -1 },
    page: 1,
    yearMode: 'year',
  };
  let ALL = [];
  let MIN_YEAR = 0;
  let MAX_YEAR = 0;
  let EN_TO_VN = {};
  const charts = {};

  // ---------- Filtering ----------
  function passes(r, skip) {
    if (skip !== 'type' && state.type && r.partnerType !== state.type) return false;
    if (skip !== 'region' && state.region && r.region !== state.region) return false;
    if (skip !== 'country' && state.country && r.country !== state.country) return false;
    if (skip !== 'year' && (state.from !== MIN_YEAR || state.to !== MAX_YEAR)) {
      if (r.year == null || r.year < state.from || r.year > state.to) return false;
    }
    return true;
  }
  const rowsFor = (skip) => ALL.filter((r) => passes(r, skip));
  const isFiltered = () => !!(state.type || state.region || state.country || state.from !== MIN_YEAR || state.to !== MAX_YEAR);

  function countBy(rows, key) {
    const m = new Map();
    for (const r of rows) {
      const k = typeof key === 'function' ? key(r) : r[key];
      if (k === '' || k == null) continue;
      m.set(k, (m.get(k) || 0) + 1);
    }
    return m;
  }

  // ---------- Shared chart bits ----------
  const tooltipBase = {
    backgroundColor: 'rgba(25,25,25,0.92)',
    borderWidth: 0,
    padding: [8, 12],
    textStyle: { color: '#fff', fontFamily: T.font, fontSize: 13 },
    extraCssText: 'border-radius:4px;box-shadow:0 4px 14px rgba(0,0,0,.18);',
  };
  const axisLabel = { color: T.ink2, fontFamily: T.font, fontSize: 12 };
  const DIM = 0.28;

  function init(id) {
    const el = document.getElementById(id);
    const c = echarts.init(el, null, { renderer: 'svg' });
    charts[id] = c;
    return c;
  }

  // ---------- 01 Year ----------
  function renderYear() {
    const rows = rowsFor('year');
    const counts = countBy(rows, 'year');
    const years = [];
    for (let y = MIN_YEAR; y <= MAX_YEAR; y++) years.push(y);
    const vals = years.map((y) => counts.get(y) || 0);
    const yearFiltered = state.from !== MIN_YEAR || state.to !== MAX_YEAR;
    const inRange = (y) => !yearFiltered || (y >= state.from && y <= state.to);
    const max = Math.max(...vals);
    const xAxis = {
      type: 'category',
      data: years,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: T.axis } },
      axisLabel: { ...axisLabel, interval: (i, v) => +v % 5 === 0 },
    };
    const yAxis = {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: T.grid } },
      axisLabel,
    };
    let series;
    if (state.yearMode === 'cum') {
      let acc = 0;
      const cum = vals.map((v) => (acc += v));
      series = [{
        type: 'line',
        data: cum.map((v, i) => ({
          value: v,
          label: i === cum.length - 1 ? { show: true, position: 'top', color: T.ink, fontWeight: 700, fontFamily: T.font, formatter: (p) => fmt.format(p.value) } : undefined,
        })),
        smooth: false,
        symbol: 'circle',
        symbolSize: 8,
        showSymbol: false,
        lineStyle: { width: 2, color: T.s1, cap: 'round', join: 'round' },
        itemStyle: { color: T.s1, borderColor: '#fff', borderWidth: 2 },
        areaStyle: { color: T.s1, opacity: 0.1 },
        emphasis: { focus: 'none' },
        endLabel: { show: false },
      }];
    } else {
      series = [{
        type: 'bar',
        barMaxWidth: 24,
        barCategoryGap: '20%',
        data: vals.map((v, i) => ({
          value: v,
          itemStyle: { color: T.s1, borderRadius: [4, 4, 0, 0], opacity: inRange(years[i]) ? 1 : DIM },
          label: v === max && v > 0 ? { show: true, position: 'top', color: T.ink, fontWeight: 700, fontFamily: T.font } : undefined,
        })),
        emphasis: { itemStyle: { color: T.navy } },
      }];
    }
    charts['c-year'].setOption({
      animationDuration: 500,
      grid: { left: 36, right: 12, top: 26, bottom: 28 },
      tooltip: {
        ...tooltipBase,
        trigger: 'axis',
        axisPointer: { type: state.yearMode === 'cum' ? 'line' : 'shadow', lineStyle: { color: T.axis }, shadowStyle: { color: 'rgba(14,61,126,0.06)' } },
        formatter: (ps) => {
          const p = ps[0];
          const label = state.yearMode === 'cum' ? 'MOU lũy kế' : 'MOU ký trong năm';
          return `<b>${p.name}</b><br>${label}: <b>${fmt.format(p.value)}</b>`;
        },
      },
      xAxis,
      yAxis,
      series,
    }, true);
    const noYear = rows.filter((r) => r.year == null).length;
    $('#n-year').textContent = noYear ? `${noYear} MOU chưa có ngày ký nên không hiển thị trên biểu đồ.` : '';
  }

  // ---------- 02 Partner type ----------
  function renderType() {
    const rows = rowsFor('type');
    const counts = countBy(rows, 'partnerType');
    const data = PARTNER_ORDER.filter((k) => counts.get(k)).map((k) => ({
      name: k,
      value: counts.get(k),
      itemStyle: { color: PARTNER_COLOR[k], opacity: !state.type || state.type === k ? 1 : DIM },
    }));
    const total = rows.length;
    charts['c-type'].setOption({
      animationDuration: 500,
      tooltip: {
        ...tooltipBase,
        trigger: 'item',
        formatter: (p) => `<b>${esc(p.name)}</b><br>${fmt.format(p.value)} MOU · ${p.percent.toLocaleString('vi-VN')}%`,
      },
      legend: {
        bottom: 0,
        left: 'center',
        icon: 'circle',
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 14,
        selectedMode: false,
        textStyle: { color: T.ink2, fontFamily: T.font, fontSize: 12 },
        formatter: (n) => `${PARTNER_SHORT[n] || n}  ${fmt.format(counts.get(n) || 0)}`,
      },
      graphic: [{
        type: 'group',
        left: 'center',
        top: '38%',
        children: [
          { type: 'text', left: 'center', top: 0, style: { text: fmt.format(total), fill: T.navy, font: `900 34px ${T.font}`, textAlign: 'center' } },
          { type: 'text', left: 'center', top: 40, style: { text: 'MOU', fill: T.ink2, font: `700 12px ${T.font}`, textAlign: 'center' } },
        ],
      }],
      series: [{
        type: 'pie',
        radius: ['48%', '72%'],
        center: ['50%', '44%'],
        padAngle: 1,
        itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 4 },
        avoidLabelOverlap: true,
        label: {
          show: true,
          color: T.ink,
          fontFamily: T.font,
          fontSize: 12,
          formatter: (p) => (p.percent >= 5 ? `{v|${p.percent.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%}` : ''),
          rich: { v: { fontWeight: 700, fontSize: 13, color: T.ink, fontFamily: T.font } },
        },
        labelLine: { length: 8, length2: 8, lineStyle: { color: T.axis } },
        labelLayout: { hideOverlap: true },
        emphasis: { scale: true, scaleSize: 4 },
        data: data.map((d) => (d.value / Math.max(1, total) < 0.05 ? { ...d, label: { show: false }, labelLine: { show: false } } : d)),
      }],
    }, true);
  }

  // ---------- Horizontal bar helper ----------
  function hbar(id, entries, { selected = '', clickable = true, labelWidth = 120, color = T.s1 } = {}) {
    const names = entries.map((e) => e[0]);
    const vals = entries.map((e) => e[1]);
    charts[id].setOption({
      animationDuration: 500,
      grid: { left: 8, right: 36, top: 4, bottom: 4, containLabel: true },
      tooltip: {
        ...tooltipBase,
        trigger: 'item',
        formatter: (p) => `<b>${esc(p.name)}</b><br>${fmt.format(p.value)} MOU`,
      },
      xAxis: { type: 'value', show: false, max: (v) => Math.max(1, v.max) },
      yAxis: {
        type: 'category',
        inverse: true,
        data: names,
        axisTick: { show: false },
        axisLine: { lineStyle: { color: T.axis } },
        axisLabel: { ...axisLabel, color: T.ink, fontSize: 13, width: labelWidth, overflow: 'truncate' },
      },
      series: [{
        type: 'bar',
        barMaxWidth: 18,
        barCategoryGap: '35%',
        cursor: clickable ? 'pointer' : 'default',
        data: vals.map((v, i) => ({
          value: v,
          itemStyle: { color, borderRadius: [0, 4, 4, 0], opacity: !selected || selected === names[i] ? 1 : DIM },
        })),
        label: { show: true, position: 'right', color: T.ink, fontWeight: 700, fontFamily: T.font, fontSize: 12 },
        emphasis: { itemStyle: { color: T.navy } },
      }],
    }, true);
  }

  // ---------- 03 Region ----------
  function renderRegion() {
    const counts = countBy(rowsFor('region'), 'region');
    const entries = REGION_ORDER.filter((k) => counts.get(k)).map((k) => [k, counts.get(k)]).sort((a, b) => b[1] - a[1]);
    hbar('c-region', entries, { selected: state.region });
  }

  // ---------- 04 Map ----------
  function pieceColor(v) {
    const p = MAP_PIECES.find((x) => v >= x.min && (x.max == null || v <= x.max));
    return p ? p.color : T.empty;
  }
  function renderMap() {
    const rows = rowsFor('country');
    const counts = countBy(rows.filter((r) => r.countryEn), 'countryEn');
    const partners = new Map();
    for (const r of rows) {
      if (!r.countryEn) continue;
      if (!partners.has(r.countryEn)) partners.set(r.countryEn, []);
      partners.get(r.countryEn).push(r.name);
    }
    const selectedEn = state.country ? Object.keys(EN_TO_VN).find((k) => EN_TO_VN[k] === state.country) : '';
    const data = [...counts].map(([en, v]) => ({
      name: en,
      value: v,
      itemStyle: en === selectedEn ? { borderColor: T.gold, borderWidth: 2.5 } : undefined,
    }));
    const marks = Object.entries(TINY).filter(([en]) => counts.get(en)).map(([en, coord]) => ({
      name: en,
      coord,
      value: counts.get(en),
      itemStyle: { color: pieceColor(counts.get(en)), borderColor: en === selectedEn ? T.gold : '#fff', borderWidth: 2 },
    }));
    const tip = (en, v) => {
      const vn = EN_TO_VN[en] || en;
      if (!v) return `<b>${esc(vn)}</b><br><span style="opacity:.75">Chưa có MOU</span>`;
      const list = (partners.get(en) || []).slice(0, 4).map((n) => `• ${esc(n.length > 60 ? n.slice(0, 58) + '…' : n)}`).join('<br>');
      const more = (partners.get(en) || []).length > 4 ? `<br><span style="opacity:.75">… và ${partners.get(en).length - 4} MOU khác</span>` : '';
      return `<b>${esc(vn)}</b> · ${fmt.format(v)} MOU<div style="margin-top:4px;font-size:12px;line-height:1.45;max-width:320px;white-space:normal">${list}${more}</div>`;
    };
    charts['c-map'].setOption({
      animation: false,
      tooltip: {
        ...tooltipBase,
        trigger: 'item',
        formatter: (p) => {
          if (p.componentType === 'markPoint') return tip(p.name, p.value);
          return tip(p.name, p.value);
        },
      },
      visualMap: {
        type: 'piecewise',
        pieces: MAP_PIECES,
        seriesIndex: 0,
        orient: 'horizontal',
        left: 0,
        bottom: 0,
        itemWidth: 22,
        itemHeight: 10,
        itemGap: 6,
        itemSymbol: 'rect',
        selectedMode: false,
        text: ['MOU', 'Số MOU:'],
        textGap: 8,
        showLabel: true,
        textStyle: { color: T.ink2, fontFamily: T.font, fontSize: 12 },
      },
      series: [{
        type: 'map',
        map: 'world',
        roam: false,
        selectedMode: false,
        boundingCoords: [[-168, 78], [180, -56]],
        aspectScale: 0.82,
        left: 0,
        right: 0,
        top: 0,
        bottom: 34,
        itemStyle: { areaColor: T.empty, borderColor: '#fff', borderWidth: 0.6 },
        emphasis: { label: { show: false }, itemStyle: { areaColor: T.gold } },
        label: { show: false },
        data,
        markPoint: {
          symbol: 'circle',
          symbolSize: 11,
          label: { show: false },
          emphasis: { label: { show: false }, itemStyle: { color: T.gold } },
          data: marks,
        },
      }],
    }, true);
  }

  // ---------- 05 Countries ----------
  function renderCountries() {
    const counts = countBy(rowsFor('country').filter((r) => r.countryEn), 'country');
    const entries = [...counts].sort((a, b) => b[1] - a[1] || collator.compare(a[0], b[0])).slice(0, 10);
    hbar('c-country', entries, { selected: state.country });
  }

  // ---------- 06 Term ----------
  function renderTerm(rows) {
    const counts = countBy(rows, 'termBucket');
    const entries = TERM_ORDER.map((k) => [k, counts.get(k) || 0]);
    hbar('c-term', entries, { clickable: false });
    const yes = rows.filter((r) => r.autoRenew).length;
    const no = rows.length - yes;
    const pct = rows.length ? Math.round((yes / rows.length) * 100) : 0;
    $('#ar-bar .ar-yes').style.flexGrow = yes;
    $('#ar-bar .ar-no').style.flexGrow = no;
    $('#ar-bar .ar-yes').style.display = yes ? '' : 'none';
    $('#ar-bar .ar-no').style.display = no ? '' : 'none';
    $('#ar-bar').setAttribute('aria-label', `${yes} MOU tự động gia hạn (${pct}%), ${no} MOU không hoặc chưa ghi rõ`);
    $('#ar-yes').textContent = `${fmt.format(yes)} (${pct}%)`;
    $('#ar-no').textContent = `${fmt.format(no)} (${rows.length ? 100 - pct : 0}%)`;
  }

  // ---------- 07 Signers ----------
  function renderSigners(rows) {
    const counts = countBy(rows, 'signerName');
    const entries = [...counts].sort((a, b) => b[1] - a[1] || collator.compare(a[0], b[0])).slice(0, 8);
    hbar('c-signer', entries, { clickable: false, labelWidth: 140 });
  }

  // ---------- KPIs ----------
  function renderKpis(rows) {
    $('#k-total').textContent = fmt.format(rows.length);
    $('#k-total-sub').textContent = isFiltered() ? `trên tổng số ${fmt.format(ALL.length)} văn bản` : 'văn bản đã ký kết';
    const countries = new Set(rows.filter((r) => r.countryEn).map((r) => r.countryEn));
    $('#k-countries').textContent = fmt.format(countries.size);
    const intl = rows.filter((r) => r.scope === 'Quốc tế').length;
    const dom = rows.filter((r) => r.scope === 'Trong nước').length;
    $('#k-intl').textContent = fmt.format(intl);
    $('#k-dom').textContent = fmt.format(dom);
    const ar = rows.filter((r) => r.autoRenew).length;
    $('#k-ar').textContent = fmt.format(ar);
    $('#k-ar-sub').textContent = rows.length ? `${Math.round((ar / rows.length) * 100)}% số MOU` : 'MOU có điều khoản AR';
    const years = [...countBy(rows, 'year')].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    $('#k-peak').textContent = years.length ? years[0][0] : '–';
    $('#k-peak-sub').textContent = years.length ? `${fmt.format(years[0][1])} MOU được ký` : ' ';
  }

  // ---------- 08 Recent ----------
  const sortKeyDate = (r) => r.date || (r.year != null ? String(r.year) : '');
  function renderRecent(rows) {
    const list = rows.filter((r) => sortKeyDate(r)).sort((a, b) => sortKeyDate(b).localeCompare(sortKeyDate(a))).slice(0, 6);
    $('#recent').innerHTML = list.length
      ? list.map((r) => `
        <li>
          <span class="tl-date">${esc(r.dateDisplay)}</span>
          <p class="tl-name">${esc(r.name)}</p>
          <p class="tl-meta">${esc([r.country, r.partnerType].filter(Boolean).join(' · '))}</p>
        </li>`).join('')
      : '<li class="empty">Không có MOU phù hợp bộ lọc.</li>';
  }

  // ---------- 09 Table ----------
  const PAGE_SIZE = 15;
  function sttNum(s) {
    const m = String(s).match(/^(\d+)([a-z]?)$/i);
    if (!m) return Infinity;
    return +m[1] + (m[2] ? (m[2].toLowerCase().charCodeAt(0) - 96) / 10 : 0);
  }
  function tableRows(rows) {
    const q = norm(state.q.trim());
    let out = q
      ? rows.filter((r) => norm([r.name, r.country, r.signer, r.partnerType, r.region, r.term, r.dateDisplay].join(' ')).includes(q))
      : rows.slice();
    const { key, dir } = state.sort;
    const val = (r) => {
      if (key === 'stt') return sttNum(r.stt);
      if (key === 'date') return sortKeyDate(r);
      if (key === 'term') return TERM_ORDER.indexOf(r.termBucket) * 100 + (r.termYears || 0);
      return r[key] || '';
    };
    out.sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      const emptyA = va === '' || va === Infinity;
      const emptyB = vb === '' || vb === Infinity;
      if (emptyA !== emptyB) return emptyA ? 1 : -1; // blanks always last
      const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : collator.compare(String(va), String(vb));
      return c * dir || sttNum(a.stt) - sttNum(b.stt);
    });
    return out;
  }
  function renderTable(rows) {
    const list = tableRows(rows);
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    state.page = Math.min(state.page, pages);
    const start = (state.page - 1) * PAGE_SIZE;
    const slice = list.slice(start, start + PAGE_SIZE);
    $('#tbody').innerHTML = slice.length
      ? slice.map((r) => `
        <tr>
          <td>${esc(r.stt) || '<span class="muted">–</span>'}</td>
          <td>${esc(r.dateDisplay) || '<span class="muted">–</span>'}</td>
          <td>${esc(r.name)}</td>
          <td>${esc(r.country) || '<span class="muted">–</span>'}</td>
          <td><span class="pill"><i style="background:${PARTNER_COLOR[r.partnerType] || '#b8bec7'}"></i>${esc(PARTNER_SHORT[r.partnerType] || r.partnerType)}</span></td>
          <td>${esc(r.signer) || '<span class="muted">–</span>'}</td>
          <td>${esc(r.term)}</td>
        </tr>`).join('')
      : '<tr><td colspan="7" class="empty">Không có MOU phù hợp.</td></tr>';
    $('#pager-info').textContent = list.length
      ? `Hiển thị ${fmt.format(start + 1)}–${fmt.format(start + slice.length)} trên ${fmt.format(list.length)} MOU`
      : '0 MOU';
    const btn = (label, page, opts = {}) => `<button type="button" data-page="${page}" ${opts.current ? 'aria-current="page"' : ''} ${opts.disabled ? 'disabled' : ''} aria-label="${opts.aria || 'Trang ' + page}">${label}</button>`;
    let html = btn('‹', state.page - 1, { disabled: state.page === 1, aria: 'Trang trước' });
    for (let p = 1; p <= pages; p++) {
      if (pages > 9 && p !== 1 && p !== pages && Math.abs(p - state.page) > 2) {
        if (p === 2 || p === pages - 1) html += '<button type="button" disabled>…</button>';
        continue;
      }
      html += btn(p, p, { current: p === state.page });
    }
    html += btn('›', state.page + 1, { disabled: state.page === pages, aria: 'Trang sau' });
    $('#pager-btns').innerHTML = html;
    document.querySelectorAll('.mou-table th').forEach((th) => {
      th.setAttribute('aria-sort', th.dataset.sort === state.sort.key ? (state.sort.dir === 1 ? 'ascending' : 'descending') : 'none');
    });
  }

  function downloadCsv() {
    const rows = tableRows(rowsFor());
    const head = ['STT', 'Quốc gia', 'Đối tác', 'Quy mô', 'MOU', 'Ngày ký', 'Người ký', 'Thời gian hiệu lực', 'Khu vực'];
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [head.map(q).join(',')].concat(rows.map((r) => [r.stt, r.country, r.partnerType, r.scope, r.name, r.dateDisplay, r.signer, r.term, r.region].map(q).join(',')));
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'dav-mou.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- Filters UI ----------
  function fillSelect(sel, items, current) {
    const first = sel.querySelector('option[value=""]');
    sel.innerHTML = '';
    if (first) sel.appendChild(first);
    for (const [value, label] of items) {
      const o = document.createElement('option');
      o.value = value;
      o.textContent = label;
      sel.appendChild(o);
    }
    sel.value = current ?? '';
  }

  function syncControls() {
    $('#f-type').value = state.type;
    $('#f-region').value = state.region;
    $('#f-country').value = state.country;
    $('#f-from').value = state.from;
    $('#f-to').value = state.to;
    $('#f-type').classList.toggle('active', !!state.type);
    $('#f-region').classList.toggle('active', !!state.region);
    $('#f-country').classList.toggle('active', !!state.country);
    $('#f-from').classList.toggle('active', state.from !== MIN_YEAR);
    $('#f-to').classList.toggle('active', state.to !== MAX_YEAR);
    $('#f-reset').disabled = !isFiltered();
  }

  function renderStatus(rows) {
    const parts = [];
    if (state.type) parts.push(PARTNER_SHORT[state.type] || state.type);
    if (state.region) parts.push(state.region);
    if (state.country) parts.push(state.country);
    if (state.from !== MIN_YEAR || state.to !== MAX_YEAR) parts.push(state.from === state.to ? `năm ${state.from}` : `${state.from}–${state.to}`);
    $('#f-status').innerHTML = parts.length
      ? `Đang hiển thị <b>${fmt.format(rows.length)}</b> / ${fmt.format(ALL.length)} MOU · ${parts.map(esc).join(' · ')}`
      : `Đang hiển thị toàn bộ <b>${fmt.format(ALL.length)}</b> MOU`;
  }

  function renderAll() {
    const rows = rowsFor();
    syncControls();
    renderStatus(rows);
    renderKpis(rows);
    renderYear();
    renderType();
    renderRegion();
    renderMap();
    renderCountries();
    renderTerm(rows);
    renderSigners(rows);
    renderRecent(rows);
    renderTable(rows);
  }

  function setFilter(patch) {
    Object.assign(state, patch);
    if (state.from > state.to) [state.from, state.to] = [state.to, state.from];
    state.page = 1;
    renderAll();
  }

  function bind() {
    $('#f-type').addEventListener('change', (e) => setFilter({ type: e.target.value }));
    $('#f-region').addEventListener('change', (e) => setFilter({ region: e.target.value }));
    $('#f-country').addEventListener('change', (e) => setFilter({ country: e.target.value }));
    $('#f-from').addEventListener('change', (e) => setFilter({ from: +e.target.value }));
    $('#f-to').addEventListener('change', (e) => setFilter({ to: +e.target.value }));
    $('#f-reset').addEventListener('click', () => setFilter({ type: '', region: '', country: '', from: MIN_YEAR, to: MAX_YEAR }));

    document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
      state.yearMode = b.dataset.mode;
      document.querySelectorAll('.tabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
      renderYear();
    }));

    charts['c-year'].on('click', (p) => {
      const y = +p.name;
      const same = state.from === y && state.to === y;
      setFilter(same ? { from: MIN_YEAR, to: MAX_YEAR } : { from: y, to: y });
    });
    charts['c-type'].on('click', (p) => setFilter({ type: state.type === p.name ? '' : p.name }));
    charts['c-region'].on('click', (p) => setFilter({ region: state.region === p.name ? '' : p.name }));
    charts['c-country'].on('click', (p) => setFilter({ country: state.country === p.name ? '' : p.name }));
    charts['c-map'].on('click', (p) => {
      const vn = EN_TO_VN[p.name];
      if (!vn) return;
      setFilter({ country: state.country === vn ? '' : vn });
    });

    let t;
    $('#q').addEventListener('input', (e) => {
      clearTimeout(t);
      t = setTimeout(() => { state.q = e.target.value; state.page = 1; renderTable(rowsFor()); }, 120);
    });
    $('#csv').addEventListener('click', downloadCsv);
    document.querySelectorAll('.mou-table th').forEach((th) => th.addEventListener('click', () => {
      const key = th.dataset.sort;
      state.sort = state.sort.key === key ? { key, dir: -state.sort.dir } : { key, dir: key === 'date' ? -1 : 1 };
      renderTable(rowsFor());
    }));
    $('#pager-btns').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-page]');
      if (!b || b.disabled) return;
      state.page = +b.dataset.page;
      renderTable(rowsFor());
      document.querySelector('.table-wrap').scrollIntoView({ block: 'nearest' });
    });

    let rt;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => Object.values(charts).forEach((c) => c.resize()), 120);
    });
  }

  // ---------- Boot ----------
  async function boot() {
    const [data, world] = await Promise.all([
      fetch('data/mou.json').then((r) => r.json()),
      fetch('data/world.json').then((r) => r.json()),
    ]);
    echarts.registerMap('world', world);
    ALL = data.records;
    const years = ALL.map((r) => r.year).filter((y) => y != null);
    MIN_YEAR = Math.min(...years);
    MAX_YEAR = Math.max(...years);
    state.from = MIN_YEAR;
    state.to = MAX_YEAR;
    for (const r of ALL) if (r.countryEn) EN_TO_VN[r.countryEn] = r.country;

    $('#hero-range').textContent = `${MIN_YEAR} – ${MAX_YEAR}`;
    $('#src-file').textContent = data.source || 'mou_data.xlsx';
    $('#src-date').textContent = data.generated ? data.generated.split('-').reverse().join('/') : '–';

    const typeCounts = countBy(ALL, 'partnerType');
    fillSelect($('#f-type'), PARTNER_ORDER.filter((k) => typeCounts.get(k)).map((k) => [k, `${k} (${typeCounts.get(k)})`]), '');
    const regionCounts = countBy(ALL, 'region');
    fillSelect($('#f-region'), REGION_ORDER.filter((k) => regionCounts.get(k)).map((k) => [k, `${k} (${regionCounts.get(k)})`]), '');
    const countryCounts = countBy(ALL, 'country');
    fillSelect($('#f-country'), [...countryCounts].sort((a, b) => collator.compare(a[0], b[0])).map(([k, v]) => [k, `${k} (${v})`]), '');
    const yearOpts = [];
    for (let y = MIN_YEAR; y <= MAX_YEAR; y++) yearOpts.push([y, String(y)]);
    fillSelect($('#f-from'), yearOpts, MIN_YEAR);
    fillSelect($('#f-to'), yearOpts, MAX_YEAR);

    ['c-year', 'c-type', 'c-region', 'c-map', 'c-country', 'c-term', 'c-signer'].forEach(init);
    bind();
    renderAll();
  }

  function whenReady(fn) {
    if (window.echarts) return fn();
    window.addEventListener('load', fn, { once: true });
  }
  whenReady(() => boot().catch((err) => {
    console.error(err);
    document.querySelector('.filters').insertAdjacentHTML('afterend', '<p style="padding:20px 56px;color:#dc3c3d">Không tải được dữ liệu. Vui lòng mở trang qua máy chủ web (ví dụ GitHub Pages).</p>');
  }));
})();
