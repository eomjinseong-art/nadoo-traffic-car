# nadoo-traffic-car — 나두 신호등 · 자동차

자동차 유튜브 영상을 AI가 요약하고 신호등(초록 볼 만함 / 노랑 요약으로 충분 / 빨강 건너뛰어도 됨)으로 나누는 피드.
사이트: https://nadoo-traffic-car.vercel.app

설정이 끝나면 사람 손 없이 돌아갑니다: **GitHub Actions(2시간마다) → 무료 Gemini → 데이터 커밋 → Vercel 자동 배포.**

## 구조

| 경로 | 역할 |
| --- | --- |
| `config/topic.json` | **주제 설정 전부**: 사이트 이름·문구·SEO, 채널 목록(RSS), 검색어, 칩, 한도, 광고 문구 |
| `scripts/run.py` | 수집(채널 RSS + 선택 YouTube API 검색) → 자막 → Gemini 판정(JSON) → `data/` 저장·보관 → 사이트 생성 |
| `scripts/build_site.py` | `data/items.json` → `site/` (index.html, data/*.json 조각, v/<id>.html, sitemap.xml) |
| `templates/` | index·item HTML 템플릿, app.js, style.css (`{{SITE_NAME}}` 같은 자리표시자를 설정값으로 채움) |
| `data/items.json` | 최근 30일·최대 3000개. 오래된 건 `data/archive/YYYY-MM.json`으로 요약만 보관 |
| `data/state.json` | 처리한 영상 ID(45일), 일별 처리 수, 마지막 실행 통계 |
| `site/` | Vercel이 그대로 서빙하는 정적 사이트 (`vercel.json`의 outputDirectory) |

### 요약 방식
1. 자막(youtube-transcript-api) → 2. 자막이 막히면 Gemini에 영상 URL을 직접 넣어 앞 10분만 분석(하루 40개, 실행당 4개 한도, 무료 등급의 하루 영상 8시간 제한 안쪽) → 3. 그래도 안 되면 제목·설명만으로 요약하고 `lowConfidence: true`로 저장해요(화면에는 표시하지 않아요).
판정 기준은 신호등 for YouTube 확장과 같아요: GREEN=영상을 직접 볼 가치, YELLOW=요약으로 충분, RED=건너뛰어도 됨(낚시·광고·알맹이 없음).

### 필터와 한도 (`limits`)
쇼츠(RSS 링크가 /shorts/ 또는 60초 이하), 이미 처리한 ID, 72시간 지난 영상, 조회수 300 미만(36시간 지나도 낮으면 제외)을 건너뜁니다. 실행당 5개, 하루 50개 상한.

### 비밀값 (GitHub Secrets)
- `GEMINI_API_KEY` (필수, 무료 키)
- `YOUTUBE_API_KEY` (선택) — 넣으면 `searchQueries`로 검색도 함(쿼리당 100유닛, 하루 약 6천 유닛). 없으면 RSS만 씀.

## 다른 주제로 복제하기 (코인·AI·주식 등)
1. 이 저장소를 새 이름으로 복제 (예: `nadoo-traffic-coin`).
2. `config/topic.json`만 바꾸기: `id`, `siteName`, `siteShort`, `siteUrl`, `counterNamespace`, `topicKo`, `tagline`, `description`, `seoKeywords`, `tagLabel`, `tagHint`, `promptTopic`, `searchQueries`, `quickChips`, `ads`, `channels`(`{id, name, lang}` — 채널 ID는 UC로 시작).
3. `data/`를 비우고(`[]`/삭제) `python3 scripts/build_site.py`로 빈 사이트 생성.
4. 스케줄러: `ci/*.yml`을 새 저장소의 `.github/workflows/`에 넣고 `GEMINI_API_KEY` 시크릿 추가 — 또는 nadoo-ops에 `traffic-car-update.yml`을 복제해 저장소 이름·deploy key 시크릿만 바꾸기.
5. Vercel에 저장소 연결(프레임워크 없음, 출력 `site`, `vercel.json` 그대로).
6. 워크플로를 수동 실행(`max_items` 30 정도)하면 첫 콘텐츠가 채워집니다.

## 장기 무인 운영 (스케줄러 위치)
- 실제 스케줄러는 **`eomjinseong-art/nadoo-ops`의 `.github/workflows/traffic-car-update.yml`** 이에요(2시간마다 + 수동 실행). 이 저장소를 쓰기 전용 deploy key(`TRAFFIC_CAR_DEPLOY_KEY`)로 체크아웃해 실행하고 데이터만 푸시해요. nadoo-ops는 이미 주간 keepalive가 돌고 있어 60일 비활성 정지에 걸리지 않아요.
- 실패하면 GitHub 기본 알림 메일이 와요.
- 데이터는 이 저장소에 커밋되므로 Vercel이 푸시마다 다시 배포합니다(빌드 없음).
- `ci/update.yml`, `ci/keepalive.yml`은 복제한 저장소에 workflow를 직접 둘 수 있을 때 `.github/workflows/`로 옮겨 쓰는 템플릿이에요(이때는 GITHUB_TOKEN으로 푸시, 시크릿은 그 저장소에).
