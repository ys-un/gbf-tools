(() => {
  const DATA_URL = "../data/schedule.json";
  const FILTER_KEY = "gbfToolsScheduleFilters";
  const categories = ["event", "collab", "battle", "update"];
  const state = {
    data: null,
    currentDate: new Date(),
    filters: loadFilters()
  };

  const categoryLabel = { event:"イベント", collab:"コラボ", battle:"バトル", update:"アップデート" };
  const pad = n => String(n).padStart(2,"0");
  const parse = value => new Date(value);
  const now = () => new Date();
  const escapeHtml = value => String(value ?? "").replace(/[&<>'"]/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[char]));

  function loadFilters(){
    const defaults = Object.fromEntries(categories.map(category => [category, true]));
    try{
      const saved = JSON.parse(localStorage.getItem(FILTER_KEY));
      return {...defaults, ...(saved || {})};
    }catch(_){
      return defaults;
    }
  }

  function saveFilters(){
    localStorage.setItem(FILTER_KEY, JSON.stringify(state.filters));
  }

  function filteredEvents(events){
    return events.filter(event => state.filters[event.category] !== false);
  }

  function fmtDate(date, includeTime=true){
    const d=parse(date);
    const md=`${d.getMonth()+1}/${d.getDate()}`;
    if(!includeTime) return md;
    return `${md} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function isSingleDay(event){
    const start=parse(event.start);
    const end=parse(event.end);
    return start.getFullYear()===end.getFullYear() && start.getMonth()===end.getMonth() && start.getDate()===end.getDate();
  }

  function eventDateText(event, includeTime=true){
    if(event.dateLabel) return event.dateLabel;
    return fmtDate(event.start, includeTime);
  }

  function rangeText(event){
    if(event.rangeLabel) return event.rangeLabel;
    if(event.title === "緊急メンテナンス") return "12/7 13:20頃 ～ 12/21 再開予定（時刻未定）";
    if(event.status) return `旧日程：${event.dateLabel || fmtDate(event.start)}${event.milestone ? "" : " ～ " + fmtDate(event.end)} ／ ${event.status}`;
    if(event.milestone) return `${eventDateText(event, true)}${event.approximate ? ' 予定' : ' 開始予定'}`;
    if(isSingleDay(event)) return eventDateText(event, true);
    return `${fmtDate(event.start, true)} ～ ${fmtDate(event.end, true)}`;
  }

  function monthDays(year, month){
    return new Date(year, month, 0).getDate();
  }

  function clampDay(date, year, month, days){
    const d=parse(date);
    if(d.getFullYear()<year || (d.getFullYear()===year && d.getMonth()+1<month)) return 1;
    if(d.getFullYear()>year || (d.getFullYear()===year && d.getMonth()+1>month)) return days;
    return d.getDate();
  }

  function getMonthEvents(events, year, month){
    const firstDay = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const lastDay = new Date(year, month, 0, 23, 59, 59, 999);
    return events.filter(event => parse(event.start) <= lastDay && parse(event.end) >= firstDay);
  }

  function renderStatus(events){
    const visibleEvents = filteredEvents(events);
    const current=now();
    const active=visibleEvents.filter(event=>!event.status && !event.milestone && parse(event.start)<=current && parse(event.end)>=current).sort((a,b)=>parse(a.end)-parse(b.end));
    const upcoming=visibleEvents.filter(event=>!event.status && parse(event.start)>current).sort((a,b)=>parse(a.start)-parse(b.start));
    const currentBox=document.getElementById("currentEvents");
    const nextBox=document.getElementById("nextEvent");

    currentBox.innerHTML=active.length ? active.map(event=>{
      const diff=Math.max(0,parse(event.end)-current);
      const urgent=diff>0 && diff<86400000;
      let remain;
      if(urgent){
        const totalMinutes=Math.ceil(diff/60000);
        const hours=Math.floor(totalMinutes/60);
        const minutes=totalMinutes%60;
        remain=hours>0 ? `残り${hours}時間${minutes}分` : `残り${minutes}分`;
      }else{
        const hours=Math.ceil(diff/3600000);
        remain=`残り約${Math.ceil(hours/24)}日`;
      }
      return `<div class="schedule_status_item${urgent ? ' is_ending_soon' : ''}"><span class="schedule_category _${event.category}">${categoryLabel[event.category]}</span><h3>${escapeHtml(event.title)}</h3><p>${rangeText(event)}</p><strong class="${urgent ? 'is_urgent' : ''}">${remain}</strong></div>`;
    }).join("") : '<p class="schedule_empty">表示対象の開催中予定はありません。</p>';

    if(upcoming.length){
      const event=upcoming[0];
      const hours=Math.max(0,Math.ceil((parse(event.start)-current)/3600000));
      const remain=hours<24 ? `開始まで約${hours}時間` : `開始まで約${Math.ceil(hours/24)}日`;
      nextBox.innerHTML=`<div class="schedule_status_item"><span class="schedule_category _${event.category}">${categoryLabel[event.category]}</span><h3>${escapeHtml(event.title)}</h3><p>${rangeText(event)}</p><strong>${remain}</strong></div>`;
    }else{
      nextBox.innerHTML='<p class="schedule_empty">表示対象の次の予定は未登録です。</p>';
    }
  }

  function renderFilters(){
    const container = document.getElementById("scheduleFilters");
    container.innerHTML = categories.map(category => `
      <label class="schedule_filter _${category}${state.filters[category] ? ' is_active' : ''}">
        <input type="checkbox" value="${category}" ${state.filters[category] ? 'checked' : ''}>
        <i aria-hidden="true"></i>
        <span>${categoryLabel[category]}</span>
      </label>
    `).join("");

    container.querySelectorAll('input[type="checkbox"]').forEach(input => {
      input.addEventListener("change", event => {
        state.filters[event.target.value] = event.target.checked;
        saveFilters();
        renderMonth();
      });
    });
  }

  function renderMonth(){
    if(!state.data) return;
    hideTooltip();

    const year=state.currentDate.getFullYear();
    const month=state.currentDate.getMonth()+1;
    const days=monthDays(year, month);
    const allVisibleEvents=filteredEvents(state.data.events || []);
    const events=getMonthEvents(allVisibleEvents, year, month).sort((a,b)=>parse(a.start)-parse(b.start));

    document.getElementById("scheduleYear").textContent=year;
    document.getElementById("scheduleMonth").textContent=`${month}月`;

    const current=now();
    const header=Array.from({length:days},(_,i)=>{
      const date=new Date(year,month-1,i+1);
      const day=date.getDay();
      const cls=[0,6].includes(day)?(day===0?" _sun":" _sat"):"";
      const today=current.getFullYear()===year && current.getMonth()+1===month && current.getDate()===i+1 ? " _today" : "";
      return `<div class="schedule_day${cls}${today}"><strong>${i+1}</strong><span>${["日","月","火","水","木","金","土"][day]}</span></div>`;
    }).join("");

    const rows=events.map(event=>{
      const start=clampDay(event.start,year,month,days);
      const end=clampDay(event.end,year,month,days);
      const left=((start-1)/days)*100;
      const width=(Math.max(1,end-start+1)/days)*100;
      const active=!event.status && !event.milestone && parse(event.start)<=current && parse(event.end)>=current ? " is_active" : "";
      const title=escapeHtml(event.title + (event.status ? `【${event.status}】` : ""));
      const cells=Array.from({length:days},(_,i)=>{
        const isToday=current.getFullYear()===year&&current.getMonth()+1===month&&current.getDate()===i+1;
        return `<i${isToday?' class="is_today"':''}></i>`;
      }).join("");
      return `<div class="schedule_row${active}${event.status ? " is_unconfirmed" : ""}"><div class="schedule_row_title"><span class="schedule_category _${event.category}">${categoryLabel[event.category]}</span><strong data-schedule-tooltip="${title}" tabindex="0">${title}</strong></div><div class="schedule_row_track">${cells}<div class="schedule_bar _${event.category}" style="left:${left}%;width:${width}%" data-schedule-tooltip="${title}" data-schedule-range="${escapeHtml(rangeText(event))}" tabindex="0"><span>${title}</span></div></div></div>`;
    }).join("");

    const timeline=document.getElementById("scheduleTimeline");
    timeline.style.setProperty("--schedule-days",days);
    timeline.innerHTML=`<div class="schedule_days"><div class="schedule_days_blank">イベント</div><div class="schedule_days_grid">${header}</div></div>${rows || '<div class="schedule_no_results">この月には、選択中のカテゴリーの予定はありません。</div>'}`;

    document.getElementById("scheduleList").innerHTML=events.length ? events.map(event=>`<article class="schedule_list_item"><div class="schedule_list_date"><strong>${event.dateLabel ? escapeHtml(event.dateLabel) : fmtDate(event.start,false)}</strong><span>${event.milestone ? (event.approximate ? '予定' : '開始') : isSingleDay(event)?pad(parse(event.start).getHours())+":"+pad(parse(event.start).getMinutes()):"期間"}</span></div><div><span class="schedule_category _${event.category}">${categoryLabel[event.category]}</span><h3>${escapeHtml(event.title)}</h3><p>${rangeText(event)}${event.note?`<br>${escapeHtml(event.note)}`:""}</p></div></article>`).join("") : '<p class="schedule_empty">この月には、選択中のカテゴリーの予定はありません。</p>';

    renderStatus(state.data.events || []);
    renderFilters();
  }

  function moveMonth(amount){
    state.currentDate = new Date(
      state.currentDate.getFullYear(),
      state.currentDate.getMonth() + amount,
      1
    );
    renderMonth();
  }

  async function init(){
    try{
      const response=await fetch(DATA_URL,{cache:"no-store"});
      if(!response.ok) throw new Error(`HTTP ${response.status}`);
      state.data=await response.json();
      const maintenance = state.data.maintenance;
      if(maintenance?.active){
        const notice = document.getElementById("maintenanceNotice");
        notice.hidden = false;
        notice.innerHTML = '<strong>緊急メンテナンス実施中</strong><h2>12月21日 サービス再開予定</h2><p>12/7 13:20頃よりAWSへの移行作業中。再開時刻は未定です。旧スケジュールは変更される可能性があります。</p><p>再開後 ～ 2/1 4:59：マルチバトル挑戦回数補填予定（Pro対象外＋2回／Pro対象3倍）。</p><p>グラブルフェス2026（12/26・27）は予定どおり開催。12/15緊急生放送で再開後のイベント日程が発表されました。</p><small>12/10公式発表・12/15緊急生放送に基づく情報</small>';
      }
      if(!Array.isArray(state.data.events)) state.data.events=[];
      state.currentDate=new Date(now().getFullYear(), now().getMonth(), 1);
      document.getElementById("scheduleUpdated").textContent=`データ更新：${fmtDate(state.data.updatedAt,true)}`;
      renderMonth();
      setInterval(()=>renderStatus(state.data.events || []),60000);
    }catch(error){
      console.error(error);
      document.getElementById("scheduleUpdated").textContent="データを読み込めませんでした";
      document.getElementById("scheduleTimeline").innerHTML='<p class="schedule_empty">スケジュールデータの読み込みに失敗しました。</p>';
    }
  }

  const tooltip = document.createElement("div");
  tooltip.className = "schedule_tooltip";
  tooltip.hidden = true;
  tooltip.setAttribute("aria-hidden", "true");
  document.body.appendChild(tooltip);
  const hoverMedia = matchMedia("(hover: hover) and (pointer: fine)");
  let tooltipTimer, tooltipTarget;
  function hideTooltip(){
    clearTimeout(tooltipTimer);
    tooltipTarget = null;
    tooltip.hidden = true;
  }
  function showTooltip(target){
    hideTooltip();
    if(!hoverMedia.matches) return;
    tooltipTarget = target;
    tooltipTimer = setTimeout(()=>{
      if(tooltipTarget !== target || !target.isConnected) return;
      const name = document.createElement("strong");
      name.textContent = target.dataset.scheduleTooltip;
      tooltip.replaceChildren(name);
      if(target.dataset.scheduleRange){
        const range = document.createElement("span");
        range.textContent = target.dataset.scheduleRange;
        tooltip.appendChild(range);
      }
      tooltip.hidden = false;
      const rect = target.getBoundingClientRect();
      const width = tooltip.offsetWidth, height = tooltip.offsetHeight;
      const left = Math.max(8, Math.min(rect.left, innerWidth - width - 8));
      const top = rect.top >= height + 16 ? rect.top - height - 8 : Math.min(rect.bottom + 8, innerHeight - height - 8);
      tooltip.style.left = `${left}px`;
      tooltip.style.top = `${Math.max(8, top)}px`;
    },100);
  }
  const tooltipTimeline = document.getElementById("scheduleTimeline");
  tooltipTimeline.addEventListener("pointerover", e=>{
    const target = e.target.closest("[data-schedule-tooltip]");
    if(target && !target.contains(e.relatedTarget)) showTooltip(target);
  });
  tooltipTimeline.addEventListener("pointerout", e=>{
    if(tooltipTarget && !tooltipTarget.contains(e.relatedTarget)) hideTooltip();
  });
  tooltipTimeline.addEventListener("focusin", e=>{
    const target = e.target.closest("[data-schedule-tooltip]");
    if(target) showTooltip(target);
  });
  tooltipTimeline.addEventListener("focusout", hideTooltip);
  window.addEventListener("scroll", hideTooltip, true);
  window.addEventListener("resize", hideTooltip);
  document.addEventListener("keydown", e=>{if(e.key === "Escape") hideTooltip();});

  document.getElementById("prevMonth").addEventListener("click",()=>moveMonth(-1));
  document.getElementById("nextMonth").addEventListener("click",()=>moveMonth(1));
  init();
})();
