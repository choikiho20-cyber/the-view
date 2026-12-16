// 상단 바 색, 등장, 폰 메뉴, 예약 문자, 사진 크게 보기 — 라이브러리 없음
(function () {
  var top = document.querySelector('.top'), hero = document.querySelector('.hero');
  if (top) {
    if (!hero) top.classList.add('solid');
    else new IntersectionObserver(function (e) { top.classList.toggle('solid', !e[0].isIntersecting); }, { rootMargin: '-76px 0px 0px 0px' }).observe(hero);
  }
  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: .12 });
  document.querySelectorAll('.rv').forEach(function (el) { io.observe(el); });

  // 첫 화면 사진 넘기기: 첫 장은 HTML 그대로, 나머지는 페이지가 다 뜬 뒤 붙여 5초 머물고 1.2초 겹쳐 넘김.
  // 움직임 줄이기 설정이면 첫 장만. 손가락·마우스를 누르고 있거나 다른 탭을 보는 동안은 멈춤.
  var tpl = hero && hero.querySelector('template.slides');
  if (tpl && !matchMedia('(prefers-reduced-motion: reduce)').matches) addEventListener('load', function () {
    var pics = [hero.querySelector('picture')], cur = 0, hold = false;
    [].slice.call(tpl.content.cloneNode(true).children).forEach(function (p) { p.classList.add('off'); hero.insertBefore(p, tpl); pics.push(p); });
    hero.addEventListener('pointerdown', function () { hold = true; });
    addEventListener('pointerup', function () { hold = false; });
    setInterval(function () {
      var n = (cur + 1) % pics.length, a = pics[cur], b = pics[n];
      if (hold || document.hidden || !b.querySelector('img').complete) return; // 아직 못 받은 사진은 다음 차례에
      b.classList.remove('off');
      if (n > cur) setTimeout(function () { a.classList.add('off'); }, 1300); // 위에 겹쳐 나타난 뒤 아래 장 숨김
      else a.classList.add('off'); // 마지막→첫 장: 위 장이 사라지며 아래 첫 장이 드러남
      cur = n;
    }, 6200);
  });

  // 사진 보내기: 폰은 공유 창(카톡·문자 등), 공유 창이 없는 PC는 링크 복사
  document.querySelectorAll('[data-share]').forEach(function (b) {
    b.addEventListener('click', function () {
      var u = b.dataset.share, t = b.dataset.title, label = b.textContent;
      var copy = function () {
        (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () {
          b.textContent = '링크를 복사했어요 · 카톡에 붙여넣기'; b.classList.add('done');
          setTimeout(function () { b.textContent = label; b.classList.remove('done'); }, 2600);
        }, function () { prompt('이 링크를 복사해 보내세요', u); });
      };
      // 공유 창은 손가락 화면(폰·태블릿)에서만. PC 공유 창은 Windows가 「연결된 기기」로 엉뚱하게 처리해 아무것도 안 뜨는 일이 있어 복사로
      if (navigator.share && matchMedia('(pointer:coarse)').matches) navigator.share({ title: t, text: t, url: u }).catch(function (e) { if (e.name !== 'AbortError') copy(); });
      else copy();
    });
  });
  // 동별 사진 페이지의 첫 장면: 누르면 바로 넘어감(안 눌러도 CSS로 4초 뒤 사라짐)
  var cine = document.querySelector('.cine');
  if (cine) cine.addEventListener('click', function () { cine.classList.add('gone'); });

  // 메뉴: 열면 지금 페이지 사진, 항목에 올리면 그 페이지 사진(넓은 PC만, 올린 것만 불러옴). 닫을 땐 접히는 동안 기다렸다 닫는다
  var sheet = document.querySelector('.sheet'), mLinks = sheet.querySelectorAll('.sheet-nav a'), mPv = sheet.querySelector('.sheet-pv'), mWide = matchMedia('(min-width:1100px)');
  function mShow(i) {
    if (!mPv || !mWide.matches) return;
    var pics = mPv.querySelectorAll('i'), p = pics[i];
    if (!p) return;
    if (!p.style.backgroundImage) p.style.backgroundImage = 'url("' + p.dataset.bg + '")';
    pics.forEach(function (x) { x.classList.toggle('on', x === p); });
    mPv.querySelector('p').textContent = ('0' + (i + 1)).slice(-2) + ' — ' + mLinks[i].textContent;
  }
  mLinks.forEach(function (a, i) {
    a.addEventListener('mouseenter', function () { mShow(i); });
    a.addEventListener('focus', function () { mShow(i); });
  });
  function mToggle() {
    if (!sheet.open) {
      var cur = 0;
      mLinks.forEach(function (a, i) { if (a.hasAttribute('aria-current')) cur = i; });
      sheet.show(); document.body.style.overflow = 'hidden'; mShow(cur);
      return;
    }
    sheet.classList.add('closing');
    setTimeout(function () { sheet.classList.remove('closing'); sheet.close(); document.body.style.overflow = ''; }, 420);
  }
  document.querySelectorAll('[data-menu]').forEach(function (b) { b.addEventListener('click', mToggle); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheet.open) mToggle(); });

  // 예약 띠: 날짜·박·인원 → 문자 한 통
  document.querySelectorAll('form.ask').forEach(function (f) {
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var d = f.date.value, n = f.nights.value, p = f.people.value, name = f.dataset.name, tel = f.dataset.sms;
      var when = d ? d.replace(/-/g, '.').slice(2) + ' 입실' : '날짜 미정';
      var body = name + ' 예약 문의드립니다. ' + when + ', ' + n + '박, ' + p + '명. 빈 날짜와 요금 알려 주세요.';
      location.href = 'sms:' + tel + '?&body=' + encodeURIComponent(body);
    });
  });

  // 현장 소리: 누를 때만 재생(자동 재생 아님), 켠 상태·위치를 기억해 다음 페이지에서 이어감
  var snd = document.querySelector('.snd');
  if (snd) {
    var au = null, want = false;
    try { want = sessionStorage.getItem('snd') === '1'; } catch (e) {}
    var mark = function (on) {
      snd.classList.toggle('on', on); snd.setAttribute('aria-pressed', on); snd.setAttribute('aria-label', on ? '현장 소리 끄기' : '현장 소리 켜기');
      try { sessionStorage.setItem('snd', on ? '1' : '0'); } catch (e) {}
    };
    var play = function () {
      if (!au) {
        au = new Audio(snd.dataset.src); au.loop = true; au.volume = .6;
        try { au.currentTime = +sessionStorage.getItem('sndT') || 0; } catch (e) {}
        addEventListener('pagehide', function () { try { sessionStorage.setItem('sndT', au.currentTime); } catch (e) {} });
      }
      au.play().then(function () { mark(true); }).catch(function () { mark(false); });
    };
    snd.addEventListener('click', function () { if (au && !au.paused) { au.pause(); mark(false); } else play(); });
    if (want) play(); // 앞 페이지에서 켰으면 이어서 — 브라우저가 막으면 꺼진 표시로 남김
  }

  // 관리 화면에 들어와 있는 기기에서만: 글 페이지 오른쪽 아래 「이 글 수정」
  var pm = location.pathname.match(/posts\/(\d+)\.html$/);
  if (pm && document.querySelector('.blog-post-content')) {
    try { if (localStorage.getItem('theview_gh_token')) { var ep = document.createElement('a'); ep.className = 'edit-post'; ep.href = '../admin.html#' + pm[1]; ep.textContent = '이 글 수정'; document.body.appendChild(ep); } } catch (e) {}
  }

  // 사진 크게 보기: 이전·다음 버튼, 옆으로 밀기, 화살표 키(버튼이 없는 화면은 닫기만)
  var lb = document.querySelector('dialog.lb');
  if (lb) {
    var img = lb.querySelector('img'), cnt = lb.querySelector('.cnt'), all = [].slice.call(document.querySelectorAll('[data-full]')), at = 0;
    var show = function (i) {
      at = (i + all.length) % all.length;
      var b = all[at]; img.src = b.dataset.full; img.alt = b.querySelector('img').alt;
      img.classList.remove('go'); void img.offsetWidth; img.classList.add('go'); // 펼쳐지는 효과를 넘길 때마다 다시
      if (cnt) cnt.textContent = (at + 1) + ' / ' + all.length;
    };
    all.forEach(function (b, i) { b.addEventListener('click', function () { show(i); lb.showModal(); }); });
    lb.addEventListener('click', function (e) {
      var c = e.target.classList;
      if (c.contains('prev')) show(at - 1);
      else if (c.contains('next')) show(at + 1);
      else if (e.target === lb || e.target.tagName === 'BUTTON') lb.close();
    });
    lb.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); });
    var x0 = null;
    lb.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (e) {
      if (x0 === null || !lb.querySelector('.next')) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) show(at + (dx < 0 ? 1 : -1));
    });
  }
})();
