(() => {
  const DATA_URL = "data/schedule.json";
  const pad = n => String(n).padStart(2, "0");
  const parse = value => new Date(value);
  const escapeHtml = value => String(value ?? "").replace(/[&<>'"]/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[char]));
  const categoryLabel = { event:"イベント", collab:"コラボ", battle:"バトル", update:"アップデート" };

  function fmtDate(value){
    const date = parse(value);
    return `${date.getMonth()+1}/${date.getDate()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function rangeText(event){
    if(event.rangeLabel) return event.rangeLabel;
    if(event.title === "緊急メンテナンス") return "12/7 13:20頃 ～ 12/21 再開予定（時刻未定）";
    if(event.status) return `旧日程：${event.dateLabel || fmtDate(event.start)}${event.milestone ? "" : " ～ " + fmtDate(event.end)} ／ ${event.status}`;
    if(event.milestone) return `${event.dateLabel || fmtDate(event.start)}${event.approximate ? ' 予定' : ' 開始予定'}`;
    return `${fmtDate(event.start)} ～ ${fmtDate(event.end)}`;
  }

  function remainingInfo(target, prefix){
    const diff = Math.max(0, parse(target) - new Date());
    const urgent = diff > 0 && diff < 86400000;

    if(urgent){
      const totalMinutes = Math.ceil(diff / 60000);
      const hours = Math.floor(totalMinutes / 60);
      const minutes = totalMinutes % 60;
      const text = hours > 0
        ? `${prefix}${hours}時間${minutes}分`
        : `${prefix}${minutes}分`;
      return {text, urgent};
    }

    const hours = Math.ceil(diff / 3600000);
    return {
      text: `${prefix}約${Math.ceil(hours / 24)}日`,
      urgent: false
    };
  }

  let scheduleData = null;

  function render(){
    if(!scheduleData) return;

    const currentBox = document.getElementById("homeCurrentEvent");
    const nextBox = document.getElementById("homeNextEvent");
    const events = (scheduleData.events || []).slice().sort((a,b) => parse(a.start) - parse(b.start));
    const now = new Date();
    const active = events.filter(event => !event.status && !event.milestone && parse(event.start) <= now && parse(event.end) >= now).sort((a,b) => parse(a.end) - parse(b.end));
    const next = events.find(event => !event.status && parse(event.start) > now);

    currentBox.innerHTML = active.length ? active.slice(0,2).map(event => {
      const remaining = remainingInfo(event.end, "残り");
      return `
      <a href="schedule/" class="home_schedule_item${remaining.urgent ? ' is_ending_soon' : ''}">
        <span class="schedule_category _${event.category}">${categoryLabel[event.category]}</span>
        <strong>${escapeHtml(event.title)}</strong>
        <small>${rangeText(event)}</small>
        <em class="${remaining.urgent ? 'is_urgent' : ''}">${remaining.text}</em>
      </a>
    `;
    }).join("") : '<p class="home_schedule_empty">現在開催中の予定はありません。</p>';

    nextBox.innerHTML = next ? `
      <a href="schedule/" class="home_schedule_item">
        <span class="schedule_category _${next.category}">${categoryLabel[next.category]}</span>
        <strong>${escapeHtml(next.title)}</strong>
        <small>${rangeText(next)}</small>
        <em>${remainingInfo(next.start, "開始まで").text}</em>
      </a>
    ` : '<p class="home_schedule_empty">次の予定は未登録です。</p>';
  }

  async function init(){
    const currentBox = document.getElementById("homeCurrentEvent");
    const nextBox = document.getElementById("homeNextEvent");
    const updated = document.getElementById("homeScheduleUpdated");

    try{
      const response = await fetch(DATA_URL, {cache:"no-store"});
      if(!response.ok) throw new Error(`HTTP ${response.status}`);
      scheduleData = await response.json();
      const maintenance = scheduleData.maintenance;
      if(maintenance?.active){
        const notice = document.getElementById("maintenanceNotice");
        notice.hidden = false;
        notice.innerHTML = '<strong>緊急メンテナンス実施中</strong><h2>12月21日 サービス再開予定</h2><p>12/7 13:20頃よりAWSへの移行作業中。再開時刻は未定です。旧スケジュールは変更される可能性があります。</p><p>再開後 ～ 2/1 4:59：マルチバトル挑戦回数補填予定（Pro対象外＋2回／Pro対象3倍）。</p><p>グラブルフェス2026（12/26・27）は予定どおり開催。12/15緊急生放送で再開後のイベント日程が発表されました。</p><small>12/10公式発表・12/15緊急生放送に基づく情報</small>';
      }
      render();
      updated.textContent = `更新：${fmtDate(scheduleData.updatedAt)}`;
      setInterval(render, 60000);
    }catch(error){
      console.error(error);
      currentBox.innerHTML = '<p class="home_schedule_empty">スケジュールを読み込めませんでした。</p>';
      nextBox.innerHTML = '<p class="home_schedule_empty">スケジュールを読み込めませんでした。</p>';
      updated.textContent = "";
    }
  }

  init();
})();
