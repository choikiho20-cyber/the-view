-- 기념일 손님: 체크아웃 때 「다음 기념일 안부 연락」에 동의한 손님만 사장님이 직접 넣는다(홈페이지는 예약을 받지 않음)
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  event_type TEXT NOT NULL,
  event_date TEXT NOT NULL,          -- YYYY-MM-DD
  product TEXT DEFAULT '',
  note TEXT DEFAULT '',
  consent_at TEXT NOT NULL,          -- 동의 받은 일시(사장님이 체크한 시각)
  withdrawn_at TEXT,                 -- 수신 거부 일시(이름·연락처는 지움)
  alert_date TEXT,                   -- 연락할 날 = 다음 기념일 - 30일
  message TEXT DEFAULT '',
  sent_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS customers_alert ON customers(alert_date);
-- AI 도구로 만든 결과: 복사·「썼어요」 체크·날짜 기록
CREATE TABLE IF NOT EXISTS outputs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tool TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,                -- JSON
  plan_date TEXT,                    -- 영상 업로드 예정일
  used_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS outputs_tool ON outputs(tool, created_at);

-- 로그인 대입 막기 표(작업실이 처음 쓸 때 스스로 만든다)
CREATE TABLE IF NOT EXISTS login_fail (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);
