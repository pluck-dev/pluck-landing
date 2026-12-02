# Portfolio index: lib/portfolio.ts 데이터 규칙, 링크 검증, 클라이언트 실명

## 링크/카피 규칙 (WHY)
- 링크는 "우리 레포에서 배포된 것"이 확인된 라이브 사이트만 건다 (상세 페이지의 "사이트 방문" 버튼도 url 있을 때만).
- 연도는 각 레포 git log 첫/마지막 커밋 연도. 지표·고객사·성과·사용자 수를 지어내지 않는다. stats 스트립은 데이터에서 계산.
  - 기획 문서의 목표 수치(정푸드 매출·거래처 수 등), 로컬 시드 값(더빙고 "만들어진 버전 0")은 카피에 쓰지 않는다. 클라이언트 자사 사이트에 공개된 문구(보령 "23년 업력")만 예외.
- 미공개/권한 불확실 클라이언트는 일반명으로 기재 (AI 의사결정 시스템 제안서 = clients/nousbo 등).
- **카영(caryoung)·바야다(bayada) 브랜드 공개 승인 (2026-11-10 오너)**: 오너가 브랜드 도메인 링크를 공개하기로 해 두 고객은 실명·로고 노출 허용. 이름 '카영 딜러 정산 플랫폼'(dealer-settlement), 'BAYADA 홈헬스케어 플랫폼'(homecare-platform), 둘 다 live. 승인 URL 6개(이 외 배포 링크 금지): 카영 웹 https://www.caryoung.co.kr/ (메인 url) · 관리자 https://admin.caryoung.co.kr/ · 클라이언트 https://dealer.caryoung.co.kr/ / 바야다 홈페이지 https://54-116-157-4.sslip.io/ko (메인 url) · 아카데미 https://academy.54-116-157-4.sslip.io/ko · 관리자 https://admin.54-116-157-4.sslip.io/. 브랜드 공개 후에도 개인정보(실명·개인 전화/메일·관리자 계정명·테스트 문의자 이름·실고객/계약 데이터)는 계속 가리고, 검증 안 된 실적 수치는 우리 지표처럼 보이지 않게 크롭. 관리자 화면은 시드/QA 캡처만(운영 관리자 로그인 금지).
- caryoung 은 2026-10 오너 지시로 live + url(client-roan-six.vercel.app) 공개 → 2026-11-10 dealer.caryoung.co.kr 로 교체(client-roan-six 는 더 이상 링크 안 함). 레포 루트의 dealer-lookup/dashboard-staff 캡처는 실명·전화번호 실데이터라 사용 금지 → 비로그인 '샘플 데이터' 프리뷰(홍길동/12가1234)만 캡처.
- THOUSAND 는 오너 확인 결과 실제 클라이언트 작업(develop-thousand/web) → category client, live. 단 라이브 푸터가 'Design concept·실제 주문/결제 없음'이라 카피에 '결제 없이 구매 흐름 시연' 명시, 주문·매출 실적처럼 쓰지 말 것.
- 노출 금지 링크: brochure-wine(타이틀에 '누보' 고객명), admin-farm-theta(타이틀에 개인명 '심재&오유마켓', 로그인만). 엔트리는 유지·무링크.
- adrock-driving: 운전면허 PLUS(Play, com.adrock.driverlicense300) 저장소 android.drive 에는 오너 커밋이 없음(leemj/이미지/jdk). 오너 커밋은 web.dororo(보일러플레이트·웹뷰 통신)와 web.drivingplus(2026-11 오너 업로드 압축본, 2025-02~04 학과왕 응모·당첨 웹뷰·보상형 광고 브리지·Amplitude) → role/features 는 이 범위로만. app.drivingplus.me 는 같은 레포 계열이지만 이후 타인이 바꾼 학원찾기 사이트라 링크로 쓰지 않음. Play 스토어 스크린샷 중 '1000만이 선택', '1,601,032,242건' 등 수치 이미지는 사용 금지.
- Figma MCP 는 gethopp/figma-mcp-bridge 포크(우리 작업 = 정밀 추출 커밋) → "포크/확장"으로 표기.
- 애드락(전 직장, 2024.07~2026.07) 작업은 오너가 올린 압축본에서만 확인 가능(GitHub adrock-dev 접근 불가). 레포에 타 작성자 커밋이 섞여 있으니 `git log --author=simjae` 범위의 도메인만 카피에 쓴다(api.drivingzone = marketing/campaign-landing/admin-auth 뿐). 오너 브리프·이력서 문구(웹 31개 미니게임, 4개 언어, PortOne 결제 등)도 압축본 코드에 없으면 쓰지 않는다.
- 애드락 압축본은 여러 개(`adrock-*-001.zip`, `-003.zip` …)로 나뉘어 온다. 새 업로드 땐 Downloads 의 같은 접두어 zip 을 전부 확인할 것(첫 작업에서 -003 을 놓쳐 Predix·드라이빙존 웹이 누락됐음).
- drivingzone-campaign 슬러그는 웹 리뉴얼+캠페인 API 를 합친 엔트리(이름 '드라이빙존 웹 리뉴얼 · 캠페인'). 라이브 캡처 시 지점 상세의 이용자 리뷰 닉네임·강사 이름, 우측 상담 위젯(전화번호) 블러. 홈의 팝업·수치 배지(8만명+, 95.27%)는 쓰지 않는다.
- predixscore: Polymarket 은 데이터 소스일 뿐 실거래·자금 수탁 없음(제품 기획서 명시) → 카피에 '가상 예측·실제 주문 없음' 유지, 베팅·수익 표현 금지. 온체인 컨트랙트는 타 작성자 작업. 압축본 .env 에 지갑 키가 있으니 열지 말 것.
- fitness-crm(판도/pando, dev-spogym 레포, 제품명 FitGenie): 고객사 미공개·배포 404 → 일반명 + 브랜드 썸네일. admin-pando qa-results/client-deliverables 의 실화면 캡처는 테스트 데이터지만 'FitGenie CRM' 로고·지점명이 보여 미사용(쓰려면 오너 확인 후 로고 블러). 옛 showreel.tsx(미사용 섹션)의 'FitGenie + 스포짐' 표기를 근거로 실명 쓰지 말 것.
- blockpick: 2026-10 인벤토리에선 '사행성' 이유로 제외했으나 2026-11-09 오너 요청으로 Flutter 유저앱만 게재. 카피는 참여·포인트·리퍼럴 구조로만, 경매·베팅·수익 표현 금지. assets 의 상품 이미지(명품·브랜드 사진)는 썸네일에 쓰지 않는다.
- 브랜드 커버 이름에 ' · '(공백 포함)이 있으면 결합 처리가 안 돼 '·'가 줄 맨 앞에 올 수 있다(긴 영문+한글 이름). 렌더 후 반드시 눈으로 확인하고 이름을 줄이거나 바꾼다(BlockPick).
- webtoon-voice 슬러그의 서비스명은 최신 코드(D:\dev\pluck\webtoon) 기준 "더빙고" → name "더빙고 · Voice Webtoon".

## 검증 결과 (2026-10-29)
- boryoung.co.kr: 라이브 HTML 메타/카피가 clients/boryoung/apps/web 과 일치 → 링크 OK.
- bayadakorea.com: (2026-10-29 당시) WordPress 라 링크 금지였음 → **2026-12-01 우리 apps/korea 로 교체 오픈, 이제 메인 링크**(아래 homecare-platform 절).
- boxon.vercel.app: 스페인어 다른 서비스(타 소유) → 우리 boxon 아님, 링크·캡처 금지.
- jeongfood.vercel.app: /admin/login 으로만 이동(공개 화면 없음). 로컬 실행은 운영 Supabase+실거래처 데이터에 붙으므로 금지 → 브랜드 썸네일.
- ndrop.kr, draw.pluck.co.kr: DNS NXDOMAIN (피처드 카드/MORE TO EXPLORE 링크 죽어 있음, 오너 결정 대기).
- admin-pando.vercel.app (FitGenie): 404 → MORE TO EXPLORE 에서 제거.
- KakaoWork exporter(tools/kakaowork/upstream): 외부 작성자(kangjung) 레포라 제외.

## 제외 레포 판단 (2026-10-29, 재검토 방지)
- pluck-dev/ad = 개인 마케팅 학습 노트, securities-cs-knowledge-base = 개인 학습 문서, simjae-fn12/hirebest = Webflow 템플릿(heavn-one) 미러, pluck-dev/ordering = '발주모아 클론', exercises-dataset = 포크, info-admin = 하루짜리 스캐폴드, clients/marketting(ALPHA 랜딩) = 하루 작업·미배포·고객 불명, maengrov-landing = README 없음(레퍼런스 클론).
- 사주 앱: 소스는 이 PC/접근 가능 GitHub 에 없음. env-collection-20260630/app-manse(구 Mac 경로 personal/app-manse)에 env 이름만 존재. 사주 기능은 pluck-dev/omen(OMEN, 기존 사주 리포트 파이프라인 재활용)에 포함 → OMEN 엔트리로 대체.
- D2C(dev-gwedo) 배포는 Vercel 로그인 보호(해시 URL만) → 브랜드 썸네일. d2c.vercel.app 등은 타인 사이트.

# Portfolio 이미지: public/work/<slug>/ 규격, 소싱 순서, 개인정보 규칙

## 규격 (WHY: 카드·상세·OG 를 한 비율로 통일)
- 모든 이미지 1600x1000(16:10) webp ≤250KB. cover.webp = 카드·상세 히어로·OG 이미지, 01..0N.webp = 갤러리(최대 6, 홀수면 첫 장 전폭).
- 모바일 화면은 390 캡처 2-3장을 #dfe3da 캔버스에 둥근 모서리+그림자로 합성 (docs/work-covers/compose.js phones()).
- 소싱 우선순위: 라이브 사이트 캡처 → 프로젝트 폴더 기존 QA/Playwright 스크린샷 → 로컬 실행(데모/모크 모드만) → 브랜드 썸네일(coverKind "brand").

## 오너 규칙: 실화면 우선, 가리고 쓴다 (2026-11-09)
- "썸네일 실제로 할 수 있는 건 실제 걸로 해줘야 고객들이 좋아한다." → 커버·갤러리는 실제 화면이 원칙. 로고·고객사명·실명·전화·닉네임·브랜드 상품 사진·검증 안 된 수치 팝업이 문제면 **블러/크롭으로 가리고 쓴다**. 브랜드 썸네일은 실화면을 구할 방법이 정말 없을 때만.
- 소스 순서: 라이브 URL(Playwright 헤드리스 캡처, 링크 안 거는 배포도 캡처는 가능) → 압축본·레포 안 실제 캡처(QA/테스트 shots, 스토어, Figma 출력) → 안전한 로컬 실행(가짜 데이터) → git 히스토리의 예전 실캡처 → 브랜드 썸네일.
- 2026-11-09 전환: fitness-crm(client-pando tests/.shots + admin qa-results, FitGenie 로고·지점·계정·이름 블러), blockpick(web-sandy-three-85 = 초기 Flutter 빌드 데모 데이터, 상품·호텔 사진/이름 블러), homecare-platform(git 5cb20bb), threads-agent(threads-scheduler/shots, 모달 밖 배경·수치 블러), contest-watch·pairing-book(기존 갤러리 실캡처를 커버로), card-news-studio(marketing-studio/connections-test.png, 로고·브랜드·프로젝트명 블러).
- 추가 전환(같은 날): voxcli 커버(VoxCLI Hub Tkinter 창, APPDATA=임시 폴더로 띄워 저장 설정·토큰 안 읽음, 기기 이름 demo-pc로 바꿔 찍음 — 기본값은 PC 호스트명이라 그대로 찍지 말 것), virtual-model-catalog(D:\ComfyUI 의 Start-Catalog.ps1 로 127.0.0.1:8189 기동 → Playwright 로 app.loadGraphData(CATALOG_ONE_QUEUE.workflow.json), 실행 버튼 안 누름. 작업 대기열 팝오버에 결과 썸네일(의류·인물)이 떠서 DOM 에서 숨기고 캡처, 끝나면 8189 PID 종료).
- 블러 박스는 원본 캡처에서 다시 만든다: 합성본 위에 덧칠하다가 본문 첫 줄까지 덮은 적 있음(threads). 핸들 줄과 본문 줄 사이가 몇 px 라 박스를 행 단위로 나눌 것. threads 는 오너 본인 핸들(simjae____)·프로필 사진도 블러.
- 아직 브랜드인 것과 이유는 docs/portfolio-inventory.md 의 '실화면 전환 감사' 표 참고.
- 합성 도구: 레포 밖 PIL 스크립트(blur/desktop/panels — panels 는 비율이 다른 폰 캡처도 그대로 둥근 패널로 배치). compose.js 의 phones() 는 9:19.5 로 강제 크롭하므로 퍼블리싱 뷰(512x672 등)에는 부적합.

## 개인정보/식별 규칙 (하드)
- 실명·전화번호·회원 명단·실데이터 어드민·토큰·실제 Discord/카톡 화면 금지. 블러하거나 제외. 데모 데이터 어드민은 OK.
- nousbo 는 브랜드명·로고·견적 금액이 보이면 안 됨. caryoung/bayada 는 2026-11-10 부터 브랜드명·로고 허용(위 승인 참고), 단 고유 통계(예: 50년/33,000+/22개국, '3,000명 이상의 에이전트')는 여전히 캡처 제외.
- farm-sales 서비스명에 개인 실명이 들어 있어 전 이미지에서 블러. seoul-home 공고의 사업자 개인명 블러. webtoon 푸터(사업자 정보) 크롭.
- setflow 라이브 캡처는 실사용자 작성자명이 보여 미사용 → build/shots 데모 데이터 캡처 사용.
- v8-cal-lab(hptunermap) 데스크톱 헤더의 'CALL 010-…' 사업장 번호는 블러(1800px 캡처 기준 x1100,y12,205x54). 푸터·CTA 프레임은 번호가 보여 미사용.
- gender-reveal 라이브는 로그인 벽 → 레포 복사본을 env 없이 로컬 실행(localStorage 데모 모드)해 캡처.
- ai-dj(D:\dev\ai-dj-navigation, Tkinter): 레포 밖 하네스(C:\Temp\djcap\cap.py)로 App 을 library.sqlite3 **복사본** 데이터 폴더로 띄워 창 클라이언트 영역 1600x1000 을 PIL ImageGrab. .venv 는 _ctypes 없음 → .venv-package 사용, 하네스는 `if __name__=='__main__'` 필수(오디오 엔진 multiprocessing spawn 이 스크립트를 재실행). 재생 버튼은 누르지 않고 GUIDE 모드 transport 위치만 옮겨 전환 구간을 찍음(소리 없음). 덱 로드 후 PERFORM 패널을 열면 행이 걸려서 04 는 빈 덱 상태 캡처. 카피: 개발 중·규칙 기반(학습 모델 아님) 명시.
- knife-sharpening(web-kal) 이미지는 레포 public/figma 의 Figma 시안 → alt 에 'Figma 시안' 명시.
- knife-sharpening: 2026-11-09 오너 지시로 url https://칼가는곳.com + live. 라이브는 웹앱을 앱으로 감싼 버전(CloudFront 랜딩)이라 레포 경로와 달라도 오너 확인으로 연결함. 커버=라이브 랜딩 캡처, 03=예전 Figma 시안.

## 브랜드 썸네일 (실화면이 없거나 노출 불가한 프로젝트, 2026-10-30)
- 오너 피드백: 프로젝트마다 따로 디자인한 임시 커버(파란 배경 '룰라.' + 가짜 폰 목업 등)가 사이트와 따로 놀았다 → 한 템플릿으로 통일. 예전 docs/work-covers/*.html·panel.js·spec-*.json 은 삭제했다(재도입 금지).
- 데이터: PortfolioProject.coverKind = "brand" | "screenshot" (필수), coverMotif?(browser/phone/window/terminal/flow), 갤러리 이미지의 diagram?{title(
 허용), flow?, items[{title,text?}]}.
- 생성: `npm run covers:brand [-- slug ...]` = scripts/render-brand-covers.mjs (Playwright + sharp, lib/portfolio.ts 를 Node 24 type-stripping 으로 직접 import). coverKind brand 의 cover.webp 와, coverKind 와 상관없이 diagram 이 있는 갤러리 이미지를 다시 만든다. Google Fonts(Noto Sans KR 800/500, Geist)를 쓰므로 네트워크 필요.
- 템플릿: 이름(굵은 한글, 2–3줄 자동 축소) + detail.oneLiner 한 줄 + 좌하단 '카테고리 · 연도' + 우측 선 글리프(라임/블루 원 = 뽑힌 점 모티프) + 우하단 PLUCK p 심볼. 톤은 카테고리로 고정: client·product=paper(#f4f4ef), app=blue(#335aeb), ai=ink(#202523). 글리프 기본값도 카테고리(client·product=browser, app=phone, ai=flow).
- 설명 패널(diagram)도 같은 톤·심볼. eyebrow/번호/파란 마침표 없음. '·'는 한 줄 맨 앞에 오지 않게 이름·한 줄 소개에서만 단어 결합(⁠) 처리 — 패널 카드 안에서는 결합하면 카드 폭이 깨져서 안 한다.
- alt 는 "{이름} PLUCK 브랜드 썸네일 — {oneLiner}" / 패널은 "… 설명 패널". 썸네일 안에 지표·가짜 UI 를 넣지 않는다.
- docs/work-covers 에는 실스크린샷 합성용 compose.js(desktop/phones/blur)와 window.js(데스크톱 앱 캡처를 캔버스 중앙에)만 남김. 이 폴더에서 실행하면 sharp 가 레포 node_modules 로 해석된다.

## 함정
- 그리드 순서(2026-11-10 오너 지정): pinnedOrder(칼가는곳·바야다·박스온·setflow·냉킵·대일·카영·드라이빙존·THOUSAND·빌라주차·젠더리빌·더빙고) 먼저, boryoung 은 맨 아래(bottomOrder), featured 에서도 boryoung 마지막. lulla·proposal-brochure 는 오너 지시로 삭제. 나머지는 `projects` = 카테고리 순 → status(live>development>case>concept) 안정 정렬. 상세 이전/다음도 이 순서. categoryOrder 는 projects 계산 전에 선언돼야 함(TDZ).
- eslint-config-next 16 의 react-hooks/set-state-in-effect 규칙: matchMedia 는 useSyncExternalStore 로 구독할 것.
- 카드 진입 애니메이션은 필터 클릭 후에만(data-animate). 초기 로드에 걸면 풀페이지 캡처/스크롤 시 흐리게 보임.
- 상태 pill 은 이미지 위가 아니라 카드 메타 행에 둔다.
- 커버를 같은 파일명으로 교체하면 로컬 `next start` 는 .next/cache/images 의 옛 최적화본을 계속 준다 → 캡처 전 .next/cache/images 삭제.
- 헤더/푸터/CTA 는 components/site-chrome.tsx 공용. 상세 페이지에선 home=false 로 "/#work" 등 홈 앵커로 연결. 홈 앵커: #work(전체 그리드) #featured #services #process #faq #contact. 상담 메일 링크는 CONTACT_MAIL/contactMail(subject).
- docs/work-covers 는 Node CJS 스크립트라 eslint globalIgnores 에 추가돼 있음.

# Portfolio 멀티 앱 엔트리: apps 필드, 바야다(웹·아카데미·관리자)·카영(웹·관리자·클라이언트) 배포·캡처 출처

## 데이터·렌더 (2026-11-10, 오너: "3개 다 보여줘야 해")
- PortfolioProject.apps?: {name, summary, url?}[] → 상세 페이지 개요 다음 '구성' 블록(3열 sage 카드, ≤700px 1열). url 은 링크가 허용된 앱에만, 카드 안 '열어 보기' pill. 히어로 '사이트 방문'(project.url)은 그대로.
- 갤러리 alt/caption 은 앱 이름으로 시작('웹 ·', '아카데미 ·', '관리자 ·', '클라이언트 ·')해 어느 앱 화면인지 밝힌다. 갤러리 최대 6 → 앱당 2장.

## homecare-platform(바야다) 정식 오픈 (2026-12-01, 오너: "바야다 다 만들어서 오픈까지 해서 플럭 사이트에도 반영")
- 레포 D:\dev\clientsayadaayada (apps/korea·academy·admin·web). 정식 주소: 공식 홈페이지 https://www.bayadakorea.com/ (apps/korea, 워드프레스 대체 = 메인 url) · 아카데미 https://bestcareacademy.com/ko · 관리자 https://admin.bestcareacademy.com/ (로그인) · 웹(고객 서비스 시안) https://43-202-243-136.sslip.io/ko (바야다 쪽 결정: web 은 sslip 유지, 이전 결과물 확인용). 옛 54-116-157-4 sslip 은 죽음(서버 이전 11-24) → 링크 금지.
- apps 4개 → 상세 '구성' 블록은 4개일 때 2x2(globals.css :has). 캡처: cover·01 = bayadakorea.com 라이브(히어로 / 서비스·소개 섹션, 협력기관 로고 섹션은 타사 로고라 제외), 02 = 예전 웹 01(git 5cb20bb), 03·04 = bestcareacademy 라이브 재캡처, 05·06 관리자 QA 그대로. 대표번호 1670-1379 는 회사 공개 번호라 그대로 둠.

## (이전 기록) homecare-platform(바야다) 3개 앱 = pluck-dev/bayada 모노레포 apps/{web,academy,admin}
- 배포: AWS EC2(개발·시연용, 무료 플랜) Caddy + sslip 호스트 — 웹 https://54-116-157-4.sslip.io/ko, 아카데미 https://academy.54-116-157-4.sslip.io/ko, 관리자 https://admin.54-116-157-4.sslip.io(로그인). 우리 레포 deploy/ec2 로 배포한 빌드(bayada 레포 .fry/MEMORY.md 'AWS 운영').
- 2026-11-10 오너 승인으로 세 앱 모두 링크(project.url = 웹). 단 IP 기반 sslip 주소라 **서버 이전 시 깨진다** → 이전·정식 도메인 생기면 project.url·apps[].url 4곳을 함께 바꿀 것.
- Vercel bayada.vercel.app(spacePluck/bayada) 은 타이틀 'Create Next App' 의 옛 빌드 + 호스트명에 브랜드 → 사용 금지.
- 캡처: 웹 = 기존 git 5cb20bb 실캡처(01·02, cover — 로고가 프레임 밖일 뿐 가린 것 없음). 아카데미 = EC2 라이브 비로그인 화면(03 홈, 04 /ko/courses), 2026-11-10 블러 없이 재캡처. 관리자 = 레포 apps/admin/.screens/redesign 의 QA 캡처(05 = 01-academy-dashboard 상단 900px, 06 = 06-website-dashboard), 로고는 그대로, 'b-academy' 계정명·최근 활동 대상·테스트 문의자 이름('김바야다','이요양')만 픽셀 블러. 운영 관리자 로그인 금지(로컬 bayada_v2 도 WP 실회원 데이터).
- '숫자로 보는 아카데미'(수료자·발급 건수) 섹션은 실적 수치라 캡처 제외.

## dealer-settlement(카영) 3개 앱 = dev-caryoung/{landing, caryoung(admin), client}
- 웹(소개) = www.caryoung.co.kr (landing 레포, adrock_simjae 커밋, 타이틀 일치) → 2026-11-10 링크 + 메인 url. 캡처 03(히어로)·04(#dealer 딜러 앱 소개 섹션) 블러 없이 재캡처(04 폰 목업의 '김카영/010-0000-0000' 은 가상 placeholder). '3,000명 이상의 에이전트'·제휴 보험사 전화번호 섹션은 캡처 제외.
- 관리자 = 링크는 https://admin.caryoung.co.kr/ (로그인 화면, 2026-11-10 승인). 예전 Vercel 배포 admin-psi-amber-83 / admin-psi-ashen 은 링크 금지. 로그인 화면 왼쪽에 제휴 보험사 담당 번호·내부 공지 보드가 공개돼 있어 캡처 안 함. 캡처 05·06 = 레포 복사본(C:\Temp\pmrun\cy-admin, .env·실데이터 json 제거)을 임시 docker postgres(55433) + prisma seed.ts·scripts/seed-test-data.ts + 가상 계약 36건(DEMO-1000…, 가상 보험사 '가나손해보험' 등)으로 로컬 실행. NEXT_PUBLIC_DB_PROVIDER=prisma, Supabase 는 더미. admin/admin1234!(시드 계정). 끝나면 컨테이너 삭제.
- 클라이언트 = https://dealer.caryoung.co.kr/ (2026-11-10, client-roan-six.vercel.app 대체). 우리 팀 client 프로젝트(client-theta-gray)는 404.
- 함정: 레포의 admin 폴더 루트에 db_contracts_*.json·backup_contracts_* 등 **실계약 덤프**가 있다 → 복사 실행 시 반드시 지운다. 루트 docs/dealer-settlement-assets 캡처도 실데이터라 금지.
- 2026-11-10 통일: 05·06 은 블러 없는 원본 캡처(C:\Temp\pfx\raw\cya_*.png)의 좌상단 '카영' 로고 영역만 마스킹본에 합성(원본엔 Next dev 'N' 배지가 있어 전체를 쓰지 않음). 데이터는 가상 계약(DEMO-*, 강샘플·정데모 등).

# Home 디자인 규칙: 상세페이지 흐름, AI 티 금지(eyebrow·장식 번호·밑줄), 한글 폰트

## 오너 피드백 (2026-10-29, WHY)
- "AI가 만든 티"를 싫어함: 작은 영문 eyebrow 라벨("03 / INDEX", "SCROLL TO EXPLORE"), 의미 없는 번호(01/02, /01, "02 /"), 장식 밑줄·little-line·행마다 hr, 거대 워터마크 텍스트, 헤드라인 끝 파란 마침표, 아무도 안 읽는 영문 태그라인 → 전부 금지. 숫자는 실제 개수일 때만.
- 구분은 선(rule) 대신 면(배경 --sage 카드, 둥근 모서리)과 여백으로. 링크는 밑줄+화살표 대신 pill 버튼(.button-primary/.button-ghost/.button-ink).
- 카피는 한국어 우선. categoryLabels/statusLabels 도 한글(클라이언트/자체 서비스/앱/AI·자동화, 라이브/개발 중/사례/콘셉트).

## 홈 흐름 = 한국 이커머스 상세페이지식 설득 구조
- 3D 히어로(PLUCK 심볼 필드 → 스크롤로 큰 심볼 하나로 수렴) → 숫자 밴드(블루 풀블리드, getPortfolioStats) → 이런 고민(다크) → 한 팀 4분야(스크롤 연동 스텝 + 스티키 실화면, 아래 #services 섹션 참고) → 라이브 클라이언트 작업 크게(featured) → 전체 그리드 → 진행 방식(번호 없음) → FAQ → 상담 CTA.
- 2026-10 오너 지시로 'THE WAY WE THINK' 스테이트먼트와 NDrop/DVIA/몇기야 아트카드 섹션 삭제(재추가 금지).
- 히어로 숫자는 getPortfolioStats 로만. live 는 "지금 접속해 볼 수 있는 서비스"로 표기(THOUSAND 처럼 실주문 없는 라이브가 있어 '운영 실적'처럼 쓰지 않기 위함). 지어낸 지표·후기·로고 금지.
- featured 는 실제 운영 클라이언트(boryoung, rba, dealer-settlement, dvia). 콜라주(hero-collage)는 2026-10 "히어로가 얌전하다(toss.im 참고)" 피드백으로 삭제 → components/hero-reel.tsx → 2026-10 feat/hero-3d 에서 Lusion 풍 3D 히어로로 교체(hero-reel 컴포넌트·CSS 삭제, public/reel 이미지는 남겨둠).

## 폰트/모션 함정
- Geist 는 한글이 없어 Windows 에서 맑은고딕으로 떨어져 헤드라인이 약해 보였음 → layout.tsx 에 Noto_Sans_KR(preload:false, --font-noto-kr)을 Geist 다음 폴백으로 추가.
- ScrollExperience 의 --progress 는 이제 모든 data-scene 에 같은 공식(뷰포트 통과율). 예전 hero 전용 핀 공식은 hero 가 고정 높이가 아니면 0→1로 튀어서 제거.
- next/image `priority` 는 Next 16 에서 deprecated → `preload` 또는 loading="eager"+fetchPriority.

# Home 서비스 섹션(#services): 스크롤 연동 스텝 + 스티키 실화면, 적용 사례 선택 규칙

## 구조와 WHY (2026-11-10, 오너 피드백)
- 오너가 폰으로 보고 "지금 이 섹션 다르게 안되나? 칼가는곳 랜딩 보니까 잘했던데" → 칼가는곳 랜딩의 '이용 방법' 블록(왼쪽 스텝 하이라이트 + 오른쪽 실제 화면 교체 + '실제 … 화면입니다' 캡션) 패턴만 재현. 칼가는곳의 에셋·카피·브랜드는 가져오지 않음. 오너는 이 칼가는곳 랜딩 스타일(차분·큰 타이포·강한 대비)을 좋아함.
- components/services-showcase.tsx(client). 데이터는 app/page.tsx 의 services(example 슬러그 + point = 포트폴리오 데이터로 뒷받침되는 한 줄). 캡션은 status 로 생성(live="지금 접속해 볼 수 있는 실제 화면입니다." / 그 외 "개발 중인 실제 화면입니다." — THOUSAND 는 실주문 없는 라이브라 '운영 중'이라 쓰지 않음).
- 동작: 네이티브 스크롤만. JS 는 [data-on] 토글과 --svc-top(헤더 실측 높이)만 쓴다. 활성 = 읽기 선(데스크톱 55%vh, ≤960px 은 스티키 스테이지 아래 남은 영역의 30%)을 지난 마지막 스텝. 포커스가 스텝 안으로 들어오면 그 스텝 활성(키보드).
- 데스크톱: 왼쪽 스텝 카드(비활성 opacity .34, 활성 흰 카드) + 오른쪽 sticky 스테이지(4개 figure 를 한 그리드 셀에 겹쳐 크로스페이드). ≤960px: 스테이지가 헤더 바로 아래 sticky(페이퍼 배경·그림자), 스텝은 그 아래로 스크롤. 프레임 폭은 min(100%, 34svh×1.6) — 실제 폰 Safari 는 innerHeight 가 ~660 이라 844 기준으로만 맞추면 글 영역이 없어짐.
- 핀 고정+진행도 방식(칼가는곳처럼 리스트 전체 고정)은 버림: 폰 실가시 높이에서 프레임+전체 리스트가 안 들어가고, 접힌 스텝의 링크가 키보드로 닿지 않음.
- reduced-motion: 스테이지 display:none, 디밍 없음, 각 스텝 안의 .svc-shot(인라인 실화면)만 표시. 인라인/스테이지 이미지는 같은 sizes 문자열(SHOT_SIZES)이라 같은 최적화 URL 을 공유.
- 스테이지 링크는 tabIndex -1(마우스용 중복), 접근 가능한 링크는 각 스텝의 .svc-link. 비활성 figure 는 visibility hidden 이라 스크린리더에 하나만 읽힘.

## 적용 사례 선택 (오너 규칙)
- boryoung(보령항공여행사)은 서비스 섹션 적용 사례에 쓰지 않는다(오너: "아래에 배치해", AI 자동화→여행사도 불일치). 후보는 오너 우선순위 목록(칼가는곳·바야다·박스온·setflow·냉킵·대일·카영·드라이빙존·THOUSAND·빌라주차·젠더리빌·더빙고)에서 coverKind screenshot 우선.
- 현재: 기획→homecare-platform(역할 기획·IA 설계), 디자인→thousand, 개발→knife-sharpening(칼가는곳 라이브), AI 자동화→webtoon-voice(AI 컷·대사 생성). point 문구는 portfolio.ts 의 description/overview/solution 에 있는 사실만.

# Hero 3D + PLUCK 심볼: lib/pluck-scene.ts, 스크롤 수렴 p, 폴백, 브랜드 에셋 재생성

## 구조와 WHY (2026-10-29, feat/hero-3d)
- 오너 요청: lusion.co 의 에너지(광택 3D 오브젝트 + 커서 물리)는 가져오되 형태는 우리 것으로. 그래서 오브젝트가 PLUCK 심볼 자체(p + 뽑혀 나온 점)이고 동반 오브젝트는 심볼에서 떼어낸 링/알약. Lusion 의 십자 파이프·다크 카드 프레임은 일부러 피했다(밝은 종이 바탕 풀블리드).
- 심볼 기하는 한 곳(lib/pluck-symbol-3d.ts, 120 그리드 좌표)에서만 정의. 평면 SVG 생성기 docs/brand/symbol-svg.js 와 좌표가 같아야 함 → 하나를 바꾸면 둘 다 바꾸고 docs/brand-symbol.md 표도 갱신.
- 진행도 p 하나만 외부 입력: hero-3d.tsx 가 p=(stickyTop - sectionRect.top)/(section 높이 - stage 높이) 를 scene.setProgress 와 CSS --p 에 같이 씀. 씬 내부 파생: gather=smooth(0.04,0.62) 소용돌이+스켈레톤 슬롯 수렴, merge=smooth(0.6,0.8) 작은 것 축소, 큰 심볼은 셰이더에서 uP 로 reveal=smooth(0.6,0.82) 노이즈 디졸브(라임 엣지). CSS: 카피 opacity 1-5p, 캡션 (p-0.76)*7. data-phase=logo(p>0.22)일 때 카피 visibility hidden(투명 버튼 클릭 방지).
- 오브젝트는 DOM 카피 박스(setCopyRect, h1/리드/버튼 union, fit-content 필수 — block 이면 박스가 전폭이 됨)를 피해 배치 + idle 동안 밖으로 밀어냄. 심볼은 거의 세운 방향(Euler 제한) + 진자 흔들림 — 자유 회전시키면 b/d/q 글자 수프로 읽혔음.
- 성능 실측(Playwright, ANGLE): 데스크톱 1440 60fps / 모바일 390 60fps. 삼각형 데스크톱 52.8k(수렴 중 피크 59.3k), 모바일 28.9k. 그림자맵은 데스크톱만. DPR 캡 1.75(모바일 1.5).
- three 는 boot 시 dynamic import + load 후 requestIdleCallback → 헤드라인이 LCP. 포스터 webp(public/brand/pluck-symbol-3d.webp)가 첫 프레임 전까지 보이고, reduced-motion/WebGL 실패/`?nofx` 면 data-state=fallback 으로 트랙 높이 auto + 포스터 정적 화면.

## 함정
- next start 실행 중에 next build 하면 옛 서버가 새 청크를 못 찾아 씬이 안 뜸(data-state 미설정). TaskStop 은 npx 래퍼만 죽이고 node 는 3311 을 계속 잡고 있음 → Get-NetTCPConnection -LocalPort 3311 로 PID 찾아 종료.
- 브랜드 에셋 재생성은 레포 밖 툴 폴더(esbuild, playwright, sharp, opentype.js, geist 설치)에서 NODE_PATH 로: `node docs/brand/symbol-svg.js public/brand`, `node docs/brand/render-3d.js`. docs/brand 는 eslint ignore.
- reduced-motion 정적 레이아웃에서 `translate: none`(또는 0 0)을 `transform: none` 옆에 두면 Next 16 CSS 미니파이어가 translate 를 날려버림 → 중앙정렬 translate 를 reduce 블록에서 리셋하지 말 것.
- 숫자 밴드의 CountUp 은 SSR 에 실제 값, 화면 밖에서 마운트될 때만 0부터 카운트(크롤러·캡처에 0 노출 방지).
- html 의 scroll-behavior:smooth 때문에 Playwright 캡처 시 scrollTo({behavior:"instant"}) 필수. 수렴 프레임은 p 위치로 스크롤 후 ~1.6s 대기(스크롤 p 를 씬이 smoothP 로 따라감).

# SEO: lib/site.ts, metadata 병합 함정, OG 폰트/webp, JSON-LD 사실만, 허브 페이지

## 규칙 (2026-10-29, feat/seo, docs/seo.md 참고)
- 사이트 상수·카피(HOME_TITLE/DESCRIPTION, categoryPages 허브 카피, projectTitle/Description)는 lib/site.ts 한 곳. canonical 호스트는 www.
- JSON-LD 는 화면에 있는 사실만: 주소·전화·평점·후기 없음(공개 정보 아님). FAQPage 는 app/page.tsx 의 faqs 배열을 그대로 써서 화면과 항상 일치. 주소가 공개되면 그때 ProfessionalService 에 추가.
- "서울"은 예전 푸터(components/sections/footer.tsx 'Seoul, KR')를 근거로 홈 description 에만 사용 — 오너 확인 대기.
- 홈 h1 = 비주얼 헤드라인 + 서비스 줄(.hero3d-lead 가 h1 안의 span). 키워드용 숨김 텍스트(display:none, sr-only 키워드) 금지. .hero3d-copy > * 가 setCopyRect 대상이라 h1 하나가 헤드라인+리드 박스.
- 검증 코드는 env(NEXT_PUBLIC_GOOGLE/NAVER/BING_SITE_VERIFICATION)로만. 코드에 하드코딩 X.

## 함정
- Metadata 는 세그먼트 간 얕은 병합: 페이지가 openGraph/twitter 를 쓰면 layout 의 openGraph 전체가 교체됨 → baseOpenGraph(locale, siteName) 스프레드 필수. canonical 은 layout 에 두면 모든 하위 페이지로 상속되므로 페이지별로만 둔다.
- 루트 app/opengraph-image 는 openGraph 를 직접 쓴 하위 페이지(허브)엔 안 붙음 → 허브는 defaultOgImage(/opengraph-image)를 명시.
- Satori(next/og)는 webp 디코딩 불가 → 프로젝트 OG 는 sharp 로 cover.webp→jpeg 변환(sharp 를 dependencies 에 명시). 가변 폰트도 불가 → assets/fonts 의 Noto Sans KR 정적 서브셋(KS X 1001 2350자 + portfolio.ts 문자). 새 카피에 희귀 글자가 생기면 python docs/seo/subset-og-font.py 재실행. 한글 줄바꿈은 wordBreak:"keep-all".
- 프로젝트 OG 라우트(/work/[slug]/opengraph-image/cover)는 빌드 때 프리렌더되지 않고 요청 시 렌더 → next.config.ts outputFileTracingIncludes 로 폰트·cover·lockup 을 함수 번들에 포함.
- next/image loading="eager" 는 Next 16 에서 <link rel=preload> 를 만든다. 홈 그리드는 폴드 한참 아래라 전부 lazy(ProjectCard eager 기본 false, 허브 첫 줄만 eager).
- sitemap lastModified 는 git log(포트폴리오 데이터/이미지 폴더). Vercel 얕은 클론에서 실패하면 빌드 시각으로 폴백.

# CRM/문의: Supabase(gpxbvtiyxgfquaiowspz, 서울), RLS 모델, /contact 서버 액션, /admin 인증, env 목록

## 구조와 WHY (2026-10-30, feat/supabase-crm)
- 스키마는 supabase/migrations/0001_crm.sql 한 파일(idempotent, SQL Editor 에 붙여넣기). lib/supabase/types.ts 는 손으로 맞춘 타입 → SQL 바꾸면 둘 다 수정. 적용·Auth 설정·env 는 supabase/README.md.
- RLS: 모든 테이블 on, anon 은 테이블 권한 자체 revoke. 공개 폼은 서버 액션(app/contact/actions.ts)이 service role 로 insert(그래서 anon insert 정책 없음). authenticated 는 public.is_admin()(JWT email ∈ admins, SECURITY DEFINER) 일 때만 전체 접근.
- 관리자 = ADMIN_EMAILS(env, 기본 admin@pluck.co.kr) **와** public.admins 둘 다 있어야 함. admins 테이블은 RLS 가 실제로 강제하는 쪽이라, env 만 있고 테이블에 없으면 로그인돼도 데이터가 안 보이므로 UI 진입부터 막는다(lib/crm/auth.ts getAdmin). 로그인 폼은 허용 주소에만 매직링크를 보내지만 응답은 항상 같음(주소 탐지 방지).
- proxy.ts(Next 16 의 middleware 대체)는 /admin/* 세션 갱신+미로그인 리다이렉트만 하는 낙관적 체크(getClaims = ES256 JWKS 로컬 검증, Auth 왕복 없음). 화면 진입 검사는 (protected)/layout 의 requireAdmin(React cache 로 요청당 1회, is_admin() RPC 1회). **데이터의 진짜 보호는 RLS** — 쓰기도 브라우저에서 바로 하므로 서버 액션 검사는 더 이상 없다.
- 관리자 쓰기는 브라우저 세션 클라이언트(RLS 적용)로만, 매번 activity_log 기록(_app/mutations.ts). projects.paid_amount 는 project_payments 트리거가 재계산 → 코드에서 직접 쓰지 말 것(낙관적 표시만 paidAmountOf 로 흉내).
- 문의 폼: zod 검증, honeypot(name=website), ip 해시(IP_HASH_SALT) 기준 시간당 5건, 첨부는 서버가 signed upload URL 발급 → 브라우저가 Storage 직접 업로드(pending/YYYY-MM/uuid/파일) → 제출 시 실제 존재하는 파일만 저장. 유입 경로는 components/source-tracker.tsx 가 pluck_src 쿠키에 기록(아래 '광고 전환 추적' 섹션의 first/last touch 참고). Discord 웹훅·activity_log 는 after() 로 응답 후 실행.

## 함정
- env 없이도 빌드돼야 함. /contact 는 정적 페이지라 isInquiryConfigured() 가 **빌드 시점** 값 → Vercel 에 키 추가 후 재배포해야 폼이 켜짐(그 전엔 mailto 폴백 카드).
- 폼 화면 캡처는 더미 키(URL+아무 문자열 anon/service)로 빌드해서 찍었다. 제출하면 "Invalid API key" → 에러 문구 표시가 정상.
- `CRM_FIXTURE=1 npm run dev` = lib/crm/fixture.ts 가상 데이터로 /admin 미리보기(dev 전용, 프로덕션 빌드에선 꺼짐, 쓰기 불가). 가상 데이터를 사이트 카피·캡처 자료로 쓰지 말 것.
- .field > label 규칙(padding:0)이 라벨형 버튼(.file-pick)을 덮어써서 `.field > .file-pick` 셀렉터를 추가해 둠.
- 칩(chip)은 투명 radio 가 칩 위에 덮인 구조 → Playwright 에선 getByText 클릭 대신 check("input[name=project_type][value=…]").
- 개인정보처리방침(app/privacy) 회사 정보는 상단 상수로 채우는 자리. 보유기간 1년은 purge_expired_inquiries() 와 맞춰져 있음.
- 검증: `npm run verify:supabase`(.env.local 읽음) — 테이블 7개, admins seed, private 버킷, anon 차단, 테스트 문의 insert→delete.

# 광고 전환 추적: Meta Pixel·GA4·네이버 wcslog(env 선택), Lead/Contact 이벤트, first/last touch 유입 기록

## 구조와 WHY (2026-11-10, 네이버 검색광고+Meta 2주 테스트, 목표 = 상담 문의)
- components/analytics.tsx(client, layout 에 마운트) + lib/analytics.ts. 각 트래커는 env(NEXT_PUBLIC_META_PIXEL_ID / NEXT_PUBLIC_GA_ID / NEXT_PUBLIC_NAVER_WCS_ID)가 있고 정규식 검증을 통과할 때만 렌더 → env 없으면 스크립트·noscript 0개. 빌드 시점 인라인이라 Vercel 에 값 넣은 뒤 **재배포** 필요. /admin 은 추적 안 함.
- 페이지뷰: Meta 는 `fbq.disablePushState=true` 로 픽셀의 자동 history PV 를 끄고 RouteTracker(usePathname+useSearchParams, Suspense)가 라우트 변경 때 직접 PageView(첫 화면은 베이스 코드가 보냄). 네이버는 wcslog.js onLoad 에서 wa 설정 → wcs.inflow("pluck.co.kr") → wcs_do(), 이후 라우트 변경마다 wcs_do(). **GA4 는 수동 page_view 를 안 보낸다** — 향상된 측정의 history 변경 PV 와 중복되기 때문.
- 전환: 문의 서버 액션이 실제 insert 했을 때만 `{status:"success", lead:true}`(honeypot 은 lead 없음) → contact-form 이 1회 trackLead(): fbq Lead, gtag generate_lead, 네이버 `wcs.trans({type:"lead"})`(공식 신 스크립트 유형 '신청완료', naver.github.io/conversion-tracking 01_script_guide_wcstrans). 구 `wcs.cnv("4","1")` 은 trans 와 중복 필터링 대상이라 쓰지 않음.
- 클릭: document 위임 리스너가 /contact 링크(cta)·tel:·mailto:·kakao.com 링크 클릭 → fbq Contact + gtag contact_click{method}. 개별 컴포넌트 수정 불필요, 새 CTA 는 /contact 로 링크만 걸면 자동 집계(또는 data-track-contact 속성). 네이버에는 클릭 전환을 안 보냄(전환 = 폼 접수만, 수치 오염 방지).
- 유입 기록: pluck_src 쿠키(30일)에 레거시 필드 + first_touch(첫 방문, 고정) + last_touch(UTM·n_*·fbclid·gclid 가 있거나 외부 referrer 인 마지막 방문; 직접 재방문은 안 덮음). 서버(lib/crm/attribution.ts sanitizeTouch)가 화이트리스트로 정리해 **기존 inquiries.source jsonb 안에** 저장 → 마이그레이션 불필요. 관리자 문의 상세 '유입 경로'와 Discord 알림 '유입' 필드에 touchSummary 표시.

## 함정
- 쿠키 4KB: 한글 n_query/n_keyword 는 인코딩 시 9배 → 3600자 넘으면 first_touch 파라미터를 버린다.
- 검증은 Playwright 로 외부 트래커 요청을 가로채 스텁(wcslog.js 는 가짜 wcs 객체) 후 fbq.queue/dataLayer/스텁 로그 확인(스크립트 C:\Temp\pluck-track). 테스트 문의는 e2e-test@pluck.co.kr 로 넣고 activity_log 와 함께 삭제.
- 개인정보처리방침에 '광고 성과 측정과 쿠키' 섹션 있음 — 트래커를 추가/교체하면 같이 갱신.

# Admin 실시간 클라이언트 구조: 단일 셸 + pushState 라우터, TanStack Query 캐시, Realtime, icn1 리전

## 구조와 WHY (2026-10-30, perf/admin-realtime)
- 오너 요청: "어드민은 SEO 불필요, 최대한 빠르게·데이터 중심·실시간 느낌". 기존 서버 렌더는 Vercel iad1(미국)→Supabase 서울 왕복이 탭마다 여러 번이라 탭 전환 중앙값 ~2.3–2.9s 였다.
- vercel.json `regions: ["icn1"]` — 함수 전체(공개 사이트 서버 액션 포함)를 서울로. Hobby 는 리전 1개만.
- /admin/* 는 전부 `app/admin/(protected)/[[...slug]]/page.tsx` 한 페이지. `_app/shell.tsx` 의 AdminRoutes 가 usePathname 으로 뷰를 고르고, 앱 내 링크(AdminLink)는 `history.pushState` → Next 가 usePathname 만 동기화하고 **서버 요청 0**. next/link 를 쓰면 RSC 왕복이 생기니 admin 안에선 쓰지 말 것.
- 데이터: inquiries/projects/clients/project_tasks/project_payments **테이블 전체**(limit 2000)를 셸 마운트 직후 병렬 prefetch, 모든 화면(대시보드 집계·상태별 카운트·검색·정렬)은 lib/crm/derive.ts 로 클라이언트 계산. 상세의 activity_log·첨부 signed URL 만 개별 쿼리(호버 시 prefetch). 데이터가 수천 건을 넘으면 페이지네이션 재검토.
- Realtime: postgres_changes 로 위 5개 테이블 캐시 패치 + activity_log INSERT 시 activity 쿼리 무효화. RLS 가 구독자별로 적용돼 admin 만 수신. 실시간이 끊긴 동안의 쓰기는 touches 테이블을 invalidate.
- **함정: channel SUBSCRIBED ≠ 변경 스트림 준비.** postgres_changes 는 서버가 system 메시지("Subscribed to PostgreSQL", extension=postgres_changes)를 보낸 뒤부터만 이벤트를 준다. 그 전에 커밋된 행은 영영 안 온다(로그인 직후 들어온 문의 누락 원인이었음). 그래서 "실시간" 표시와 catch-up refetch 는 이 system 메시지 기준. publication(0002_realtime.sql) 누락 시에도 채널 join 은 성공하니 실시간이 안 되면 publication 부터 확인.
- 쓰기: 브라우저에서 crypto.randomUUID() 로 id 를 만들어 insert → 캐시에 즉시 반영/즉시 상세로 이동, 실패 시 스냅샷 롤백 + 에러 토스트. 문의→프로젝트 전환도 클라이언트(같은 이메일 고객 재사용 판단은 캐시 기준).
- CRM_FIXTURE=1 dev 모드: layout 이 fixture 데이터를 seed 로 넘겨 캐시에 심고 fetch/realtime/쓰기를 끈다. proxy 는 fixture 모드면 통과(env 가 있을 때 login↔/admin 무한 리다이렉트 방지).

## 함정
- Next dev(Turbopack) 는 라우트 파일을 지운 직후 HMR 패닉→무한 새로고침이 날 수 있음 → dev 서버 끄고 `.next/dev` 삭제 후 재시작.
- 폼은 defaultValue 를 쓰므로 원격 변경 시 반영되도록 form key 에 행 값들을 넣어 리마운트한다.
- 성능 측정/실시간 e2e 스크립트(Playwright)는 레포 밖 임시 폴더에서 돌렸다. 테스트 문의는 email `e2e-test@pluck.co.kr` 로 넣고 activity_log 와 함께 지운다.

# CRM 영업 리드(leads): 폐업 개발사 아웃바운드, inquiries 와 분리, url dedupe, 임포트 출처

## 구조와 WHY (2026-11-02, 0003_leads.sql)
- 오너 요청 "폐업 영업": 외주 개발사가 폐업/연락두절이라 사이트·앱·ERP 를 못 고치는 회사를 찾아 먼저 연락. 스크랩한 잠재고객이라 **inquiries 에 넣지 않는다** — inquiries 는 email·동의 필수이고 인바운드 통계·Discord 알림에 섞인다. 별도 테이블 public.leads(kind = lead | competitor, campaign 기본 '폐업 개발사').
- 경쟁업체(같은 시장에서 "폐업 업체 유지보수"를 파는 곳)도 같은 테이블에 kind='competitor', status='skip' 으로 둔다. 화면에서 구분 select 로 전환.
- posted_at·quality(상/중/하)·freshness(A/B/C)·recruit_status 는 **원문 문자열 그대로**(출처마다 "2026-10-27 (5일 전)", "확인 못 함", "2019" 처럼 제각각). 정렬은 leads.tsx 의 rank 맵으로.
- RLS/realtime/activity_log 는 다른 CRM 테이블과 동일(store.tsx TABLES 에 leads 포함 → 전체 prefetch + 실시간 패치). activity_log.entity check 에 'lead' 추가. 상세 화면 없음: 목록에서 상태 select·메모 인라인 편집.

## 임포트 (재실행 안전)
- url unique index 로 dedupe(NULL 은 충돌 안 함). 임포트는 `on conflict (url) do update set col = coalesce(leads.col, excluded.col)` — **빈 칸만 채우고 상태/메모는 절대 덮지 않는다.**
- 네이버 카페 링크는 검색마다 `?art=` 토큰이 달라 같은 글이 다른 url 이 됨 → origin+pathname 으로 정규화해서 넣는다. 지식iN 은 쿼리 유지(docId).
- 1차 출처(2026-11-01, Oinzi 수집): `Documents/Oinzi/AI 작업/2026-11-01 폐업개발사 고객 리드.csv`(45, 구분 "A-위시켓 공고" 등 → source), Oinzi run `leads_naver.csv`(25, freshness 보강, 9건 신규), `2026-11-01 경쟁업체 목록.txt`(25). 결과 리드 54 + 경쟁 25.
- 함정: 경쟁업체 이맥스솔루션의 출처 url 이 리드(MES 카페 글)와 같아 unique 충돌 → 회사 사이트 url 로 넣고 원래 글은 memo 에 남김. 임포트 스크립트는 레포 밖(C:\Temp\pluck-leads)에 두고 pg 풀러 접속, 비밀번호는 env 로만.

## 연락처 컬럼·역추적 캠페인 (2026-11-02, 0004_lead_contacts.sql)
- company/website/phone/email/contact_form_url/agency/signals 추가. 리스트에 tel:/mailto:/폼 링크와 "연락처 있음" 필터.
- 캠페인 '폐업 개발사 역추적' = 사이트 하단 "Designed by/제작" 제작사 → 제작사 도메인 상태 확인 + 방치 신호(SSL 만료, ©≤2020 등)로 등급. 실제 '제작사 폐업 확인'은 일부뿐이고 대부분은 방치 신호 기반이라 콜 전에 사이트 직접 확인.
- 연락처는 회사가 공개한 사업용만. 광고성 메일·문자 대량 발송 금지(정보통신망법 제50조) → 전화/문의 폼 1:1. 수집 스크립트는 레포 밖 C:\Temp\closed-agency-leads.

# Portfolio 인벤토리: 포함/제외 판단 기준, 소스 위치, 오너 확인 대기 (docs/portfolio-inventory.md)

## 규칙 (2026-10-30, feat/portfolio-complete, 40→54)
- 전체 목록과 제외 사유는 docs/portfolio-inventory.md 가 원본. 새 레포를 검토하면 그 표에 먼저 추가한다(재조사 방지).
- 포함: 자기 커밋이 있는 실제 작업(내부 도구·실험 포함). 제외: 자기 커밋 없는 포크, 타사 사이트 클론·레퍼런스 재현물, 튜토리얼, 하루 미만 무기능 스캐폴드, 트레이딩·크립토 시그널, ibctgit, 개인 노트, 실데이터 폴더.
- 별도 GitHub 계정 spacePluck(space.pluck@gmail.com) 도 오너 것. Vercel 프로젝트 대부분이 여기에 연결돼 있고 일부 레포는 pluck-dev 로 못 읽음 → `npx vercel api "/v6/deployments?app=<name>&target=production"` 의 meta.githubCommitAuthorName 으로 작성자·기간 확인(adrock_simjae = 오너).
- 오너 확인 대기: MODOOCAR 가 고객 작업인지 자체 사업인지, 페어링 북 코드(비공개), Figma MCP 확장의 오너 커밋 위치.
- Oinzi 는 2026-10-30 현재 빌드(publish/oinzi.exe 0.9.1)를 임시 프로필로 재캡처(영상 포함). 설정·환영 화면엔 계정 이메일·사용자 경로가 보여 사용 금지. threads-scheduler shots 는 타인 핸들·아바타가 보여 사용 금지. marketing-studio 화면은 고객사(바야다) 브랜드라 사용 금지.

# Portfolio 영상·실화면 캡처: ProjectVideo 스펙, WorkVideo/CardPreview, 프로젝트 타입별 캡처 레시피

## 데이터·렌더 (2026-10-30, feat/portfolio-media)
- 갤러리 항목은 ProjectMedia = 이미지 | { type:"video", src(mp4), webm?, poster, alt, caption? }. 프로젝트 `demo?` 는 상세 히어로(커버 자리)와 홈 카드 호버 미리보기에 쓰인다. 정적 이미지 자리(홈 featured inset 등)는 mediaStill() 로 poster 사용.
- components/work-video.tsx: WorkVideo 는 next/image 포스터(children) 위에 <video> 를 겹친다 — LCP·첫 페인트는 최적화된 포스터 이미지, 재생 시작(playing) 후에만 video opacity 1 → 레이아웃 시프트 0. video 에 poster 속성을 주지 않는 이유: 원본 webp 를 한 번 더 받게 됨. IntersectionObserver(0.35)로 화면 안에서만 재생, reduced-motion 이면 자동재생 안 하고 가운데 큰 재생 버튼. 자동재생 거부(play() reject)도 큰 버튼. 일시정지 토글은 항상 있음(WCAG 2.2.2).
- CardPreview: (hover:hover)+(pointer:fine) 에서만, 첫 pointerenter 때 src 를 붙인다(preload none) → 그리드가 영상을 미리 받지 않음.
- 영상 규격: 1440x900(16:10) H.264 mp4, 오디오 없음, fps 30, crf 30, -movflags +faststart, 8–24s, 목표 ≤2.5MB(실측 0.2–1.6MB). 포스터 = 0.5s 프레임을 1600x1000 webp(첫 프레임은 회색/빈 화면일 때가 많음). 모바일 녹화는 390x844 를 1600x1000 #dfe3da 캔버스에 둥근 마스크+그림자로 합성(ffmpeg alphamerge).
- 캡션은 '로컬 실행 화면 녹화 — A → B (샘플 데이터)'처럼 출처와 데이터 성격을 밝힌다.

## 캡처 레시피 (레포 밖 C:\Temp\pmcap 하네스, playwright/sharp 는 NODE_PATH=레포 node_modules)
- 공통: 프로젝트를 C:\Temp\pmrun 으로 robocopy(.env*/node_modules/.git 제외) 후 설치·실행 → 원본 폴더·실데이터 무변경. 끝나면 포트로 PID 찾아 종료.
- Playwright recordVideo 는 size 를 viewport 와 같게(DSF2 모바일에 size 2배를 주면 왼쪽 위 1/4만 찍힘). 시작 지점은 첫 의미 있는 프레임에서 mark() 로 트림.
- WebGL(three) 앱은 headless 에서 `--enable-unsafe-swiftshader --use-angle=swiftshader --ignore-gpu-blocklist` 없으면 캔버스가 비어 보인다(jarvis).
- Supabase 앱: NEXT_PUBLIC_SUPABASE_URL 을 가짜 로컬 주소로 빌드하고 Playwright context.route 로 PostgREST(/rest/v1/<table>, eq 필터, Accept vnd.pgrst.object = single, /rpc) 를 가짜 데이터로 응답(lucky-draw). 실 DB 접속 없음.
- Postgres 앱(online-store): docker 로 임시 postgres:17 컨테이너(55432) + db/migrate.mjs, 샘플 고객 가입→모의결제(ALLOW_MOCK_PAYMENTS)로 주문 3건 만든 뒤 어드민 녹화, 끝나면 컨테이너 삭제.
- Flask(threads_auto/web): 임시 venv + DATABASE_URL=sqlite 임시 파일, 샘플 사용자·구독을 모델로 직접 생성.
- Electron 렌더러(vox-studio): out/renderer 를 정적 서빙하고 addInitScript 로 window.api 를 재귀 Proxy 스텁(목록=[], on*=unsubscribe, 샘플 보이스 2개) → 파이썬 엔진 없이 실제 UI.
- WS 로 상태를 받는 HUD(jarvis): window.__pluckyNative=true 로 WebSocket 대신 브리지 모드 → page.evaluate(pluckyPush) 로 상태 스크립트 재생. 캡션에 '데모 스크립트' 명시.
- Flutter: 임시 클론에 `flutter create . --platforms web` → `flutter build web` → python http.server. 입력은 좌표 클릭+keyboard.type(캔버스 렌더). dart:io Platform 을 쓰는 앱(OMEN)은 웹에서 즉시 크래시.
- Windows 데스크톱(Oinzi): OINZI_DATA_DIR=임시 폴더로 실행(이 env 가 있으면 Rebrand 마이그레이션이 실 AppData 를 건드리지 않음). Python 3.10(anaconda 파이썬은 _ctypes 없음) + win32gui 로 클라이언트 1600x1000 배치·클릭, 영상은 ffmpeg gdigrab 영역 녹화. 첫 화면 환영 대화상자에 Claude/Codex 계정 이메일이 보이므로 녹화 전에 닫는다.
- 라이브 사이트 녹화 시 개인 이름은 addInitScript 로 해당 텍스트 요소에 blur(5px) (rotc-seating 행사 일정의 강사 이름).

## 함정
- Python 으로 portfolio.ts 를 고칠 때 text 모드 write 는 Windows 에서 CRLF 로 바꾼다 → newline="
" 필수.
- vip-care 라이브에서 '복용 완료'를 누르면 Supabase env 누락 에러로 화면이 하얗게 된다(라이브 버그) → 녹화에서 누르지 않음.
- threads_auto web 의 /pricing 은 플랜 필드 일부가 'undefined' 로 나온다(실버그) → 캡처 미사용.

# 광고 랜딩 /lp/start (Meta 이벤트 페이지): 짧은 폼, source.form=lp-start, noindex, 크리에이티브 위치

## 구조와 WHY (2026-11-11, 오너: "보통 이벤트페이지 같은 걸로 새로 만들어서 한다")
- app/lp/start: 오퍼(기획안 초안·예상 견적·일정, 상담·견적 무료) → 할 수 있는 것 4종(포트폴리오로 뒷받침되는 것만 — 키오스크 사례는 없어 섹션엔 안 넣고 폼 칩에만 '키오스크·자동화') → pinned 8개 실화면(보령 금지) → 진행 방식 → FAQ(비용·기간은 숫자 없이 '상담 후 범위로') → 폼. 메인 nav·sitemap 에 넣지 않고 robots noindex.
- 폼은 새 백엔드 없이 app/contact/actions.ts 의 submitStartInquiry → 공용 saveInquiry(레이트리밋·insert·activity_log·Discord). 연락처 한 칸에 전화 or 이메일 → email 컬럼이 NOT NULL 이라 전화만 남기면 email = ''(관리자 화면은 '-' 표시). 칩→project_type 매핑은 lib/crm/constants.ts START_WANTS, 원래 칩 이름은 message 첫 줄 '만들고 싶은 것: …'.
- 태깅: inquiries.source.form = "lp-start" (+ source.page "/lp/start", UTM 은 기존 pluck_src 쿠키 last_touch). Discord 제목 '[이벤트 페이지]', 관리자 '접수 페이지 … (광고 이벤트 페이지)', activity_log actor public:lp-start, Lead 이벤트 content_name/form = lp-start.
- "use server" 파일은 async 함수만 export 가능 → 상수(START_WANTS 등)는 constants.ts 에.
- 모바일 하단 고정 CTA(sticky-cta.tsx)는 히어로 버튼이 화면 밖 & 폼 섹션이 화면 밖일 때만 보임.
- 광고 크리에이티브 v3(4:5·9:16 × A 오퍼/B 증거/C 업무시스템)와 카피는 레포 밖 C:\Temp\meta\v3 (HTML 원본 _tools). 랜딩 URL utm_content=A|B|C.

# 광고 랜딩 /lp/quote: 개발비 30초 계산기, 가격표 lib/quote/pricing.ts 출처, 신뢰 문구 오너 확인 대기

## 구조와 WHY (2026-11-11, 오너: "후킹이 하나도 안 끌려… 꼭 우리 프로젝트로 안 만들어도 돼")
- 포트폴리오형(/lp/start)이 안 끌려서 훅 먼저인 퀴즈 퍼널을 따로 만듦(/lp/start 는 유지). 5문항(무엇·화면 수·기능 다중·디자인·일정) 탭만 → 결과(가격·기간 범위, 기능, 비용 요인) 즉시 공개 → 그 아래 상세 견적서 폼(이름·연락처·메모·동의).
- 가격 근거 = 오너가 위시켓·크몽에 실제 낸 외주 제안 금액(구인구직/위시켓·크몽 지원내역.md, 상주 제외). 계약가가 아니라 제안가라 화면엔 항상 '참고 범위, 상담 후 확정'. 숫자 조정은 lib/quote/pricing.ts 한 곳. 키오스크 단가 근거는 아직 없음.
- 서버(submitQuoteInquiry)가 답변으로 다시 계산해 message 에 '[개발비 계산기 답변]' + 참고 범위를 붙인다(클라이언트 금액 안 믿음). source.form = "lp-quote", Discord '[견적 계산기]', Lead content_name lp-quote, 결과 도달 시 fbq trackCustom QuoteCalculated / gtag quote_calculated.
- 신뢰 문구(lib/quote/trust.ts: 개발자 직접 답장·매주 진행 화면 공유·소스코드 전부 이전)는 코디네이터 제안 문구 그대로 → **오너 확인 전**. 못 지키면 지울 것.
- 함정: .inquiry-form input 셀렉터가 강해서 퀴즈 폼 입력 배경은 !important 로 덮음. JSX 텍스트 '\u00a0' 이스케이프는 안 먹으니 실제 NBSP 문자나 {"..."} 사용.
- 크리에이티브 v4(Q/G/S/E + Q 캐러셀)는 C:\Temp\meta\v4.

# 광고 랜딩 /lp/dev (메인 광고 LP): ?v= 헤드라인 변형, 퀴즈 공유 컴포넌트, source.form=lp-dev+variant, 오너 설정 config.ts

## 구조와 WHY (2026-11-12, 근거 = C:\Temp\lpresearch\report.md 청사진 S0–S11)
- 리서치 결론(장기 게재 경쟁 LP 공통): 광고별 전용 LP, 가격 공개, 첫 화면 안 퀴즈, 손에 쥐는 무료 결과물, 응답 시간 약속, 모바일 하단 고정 바 2버튼, 견적서 읽는 법 교육. /lp/start(포트폴리오형)·/lp/quote(계산기)는 유지하고 /lp/dev 를 메인 광고 LP 로 새로 만듦. nav·sitemap 제외, noindex.
- 헤드라인은 광고 문구와 맞추려고 `?v=price|work|solo`(기본 price, 그 외 값은 price). searchParams 를 읽어 /lp/dev 는 동적 렌더(ƒ) — 정적+클라이언트 교체는 헤드라인 깜빡임이 생겨서 버림.
- 퀴즈는 components/quote/quote-quiz.tsx 하나(useQuoteQuiz·QuizQuestions·KindOptions·QuoteResultCard·QuoteLeadForm). /lp/quote 의 quote-funnel 도 이걸 쓴다 → 퀴즈 UI 를 고치면 두 LP 모두 바뀜. /lp/dev 는 DevQuizProvider(context) 하나로 히어로 1번 질문과 S10 퀴즈가 상태를 공유: 히어로에서 유형을 고르면 pickKind → 2번 질문 + #quiz 로 스크롤. /lp/dev 퀴즈는 intro 없이 step 1 부터(firstStep=1, 1번에서 뒤로가기 비활성).
- S3 는 status live + url + coverKind screenshot + 보령 제외(오너 규칙)만 자동 선별(현재 19개, 정푸드는 brand 커버라 빠짐). 탭 분류는 disciplines 키워드 정규식(page.tsx TYPE_RULES) — 새 프로젝트의 disciplines 영문 태그가 규칙에 안 걸리면 '웹사이트'로 떨어지니 확인. 데스크톱은 9개 + 더 보기, 모바일은 가로 스와이프 전부.
- 히어로 증거 칩은 getPortfolioStats(projects) 그대로(보령·정푸드 포함 live 21) — 홈과 같은 숫자를 쓰려고. S3 개수(19)와 다른 게 정상.
- 리드: submitDevInquiry → 공용 quoteInquiry(서버가 답변으로 다시 계산) → saveInquiry(form "lp-dev", sourceExtra {variant}). inquiries.source.variant 추가(jsonb 라 마이그레이션 없음). Discord 제목·관리자 표기는 constants.ts formLabel() = "광고 LP · v=price". Lead content_name "lp-dev". message 첫 줄 "[광고 LP v=…]".

## 오너 설정 / 확인 대기
- app/lp/dev/config.ts: KAKAO_URL(빈 값이면 카카오 버튼 없음 — 채널이 없어서 지어내지 않음), REPLY_PROMISE("영업일 기준 하루 안에 답장", 문장 끝이 '답장'이어야 "…답장드립니다"로 자연스러움), PLAN_PROMISE(기획안 소요 "상담 후 영업일 기준 2~3일" — 오너 확인 전 가정값).
- S6·FAQ 의 신뢰 문구는 lib/quote/trust.ts(오너 확인 전). '1인이면 바쁠 때' 답 = 동시 진행 수 제한 + 계약 전 일정 확정(오너 지시 문구). 가격표 캡션 'VAT 별도'는 오너 지시.
- 푸터 사업자 정보는 사이트 푸터와 동일(상호·메일·GitHub) + 개인정보처리방침. 대표자·사업자번호·주소는 app/privacy COMPANY 가 비어 있어 미표시 — 채워지면 LP 푸터에도 추가할 것.

# 광고 랜딩 /lp/go (v4 수제 톤): 실화면+손그림 메모, 1인칭 해요체, 사이트 토큰 재사용, source.form=lp-go

## v4 = "AI 티" 제거 (2026-11-13, 오너: "바꾸라 했더니 다시 AI 티 팍팍 나네")
- v3(네이비 그라데이션·3D 클레이 마스코트·생성 아이콘·Chapter 01 라벨·모노 숫자·비교표·카운트업·떠 있는 견적 칩)를 전부 걷어냄. public/lp/go 생성 이미지, go-chrome.tsx, go-motion.tsx 삭제. **재도입 금지.**
- 레퍼런스(vibisolution.com/product/6) 구조도 계속 금지: 480px 다크 컬럼, 라임+핑크, 하단 고정 바, sticky 탭, 체크 배지 카드 스택.
- (v4 구조, v5 에서 교체됨 → 아래 "v5 = 영상 우선") 소개 h1 2줄 + 실화면 1개 → 스토리 블록 4개(문제→만든 것→링크) → 가격표 → 번호 목록 → 퀴즈 → FAQ dl.
- 실화면: app/lp/go/shot.tsx `Shot` = public/work 이미지 + crop[x,y,w,h](원본 1600x1000 픽셀 좌표) + marks(ring/arrow/note). 마크 좌표도 원본 픽셀 기준이라 crop 을 바꿔도 대상에서 안 벗어남. 메모(.mk-note)는 HTML 이라 화면 크기와 상관없이 글자 크기 고정 → 폰(390)에서 겹치는지 꼭 캡처로 확인. 세로로 긴 폰 크롭(is-tall)은 메모를 화면 오른쪽 바깥(x > crop 끝)에 두고 미디어 열에 오른쪽 여백을 준다.
- 캡션은 portfolio 의 정직성 표기 유지: '(로컬 실행, 가상 데이터)', '(QA 캡처, 계정명 가림)', '(데모 데이터)'. 스토리 문장은 lib/portfolio.ts 의 problem/solution/overview 사실만, 오너 말투(1인칭 해요체). 바야다는 'EC2 개발·시연 서버'라고 그대로 씀.
- 모션은 두 개뿐: 손그림 선이 한 번 그려짐(go-draw.tsx IntersectionObserver → .is-drawn, pathLength=1 dashoffset), 퀴즈 질문 전환(.go-step, step 을 key 로). 숨김 시작 상태는 `(prefers-reduced-motion: no-preference) and (scripting: enabled)` 안에서만.
- 리드 경로는 그대로: go-quiz.tsx → submitGoInquiry → form "lp-go", 동의 안내(ConsentNotice)·허니팟은 QuoteLeadForm 안. noindex.

## AI 티 체크리스트 (모든 새 페이지·LP 에 적용, 오너 규칙)
- 금지 그래픽: 생성 이미지 전부(3D 클레이 마스코트·아이콘·글로우 오브), 네이비→블루 그라데이션, radial glow, 그리드 라인 배경, 글래스모피즘/backdrop blur, 네온, 모든 요소에 drop-shadow.
- 금지 장치: 영문 라벨(Chapter 01, eyebrow), 장식용 모노 숫자, 'PLUCK |' 같은 pill kicker 배지, 똑같은 카드 그리드, 티커/마키, 모든 블록 scroll fade-up, 버튼 shine sweep, 카운트업 숫자, 떠 있는 칩·하단 고정 바.
- 금지 카피: "~말고, ~보세요" 슬로건, 혜택 3개 나열(triad), "흔한 외주 vs PLUCK" 비교표, em dash(—), 완벽히 평행한 문장 반복.
- 대신: 사이트 토큰·컴포넌트(.shell .wordmark .header-contact .button* .section-title .qz* .footer, --paper/--ink/--blue/--sage) 재사용, 실제 스크린샷을 크게·일부는 디테일로 크롭, 손그림 링·화살표·짧은 메모(손글씨 웹폰트는 사이트가 안 쓰므로 Noto Sans KR 700 + 살짝 기울임), 1인칭 구어 해요체, 실제 숫자(getPortfolioStats·pricing.ts)만. 섹션마다 '왼쪽 제목/오른쪽 내용'만 반복하지 말고 한 칼럼 섹션을 섞는다.

## v5 = 영상 우선 + 텍스트 다이어트 (2026-11-13, 외부 마케터: "텍스트 밀도가 너무 높아서 불필요한 거 다 날리고 이미지랑 영상 위주로. 진짜 바보도 설득될 정도로")
- 구조(v6 에서 연출 5종 추가 → 아래 "/lp/go v6 연출 5종"): 상단 바(파란 "견적 받기") → 히어로(h1 "상담한 개발자가 / 직접 만들어요" + "홈페이지 · 앱 · 업무 시스템" + 큰 숫자 56/21(getPortfolioStats, 작은 라벨, v6 부터 split-flap) + 버튼 1개 + 폰 1대 히어로 릴, 아래 "히어로 비주얼 규칙") → 쿠폰 무대 → 최근에 만든 것 = 릴(2026-11-13 부터 냉킵·Setflow·THOUSAND·DVIA·카영·BAYADA 순, 아래 "보여주기 순서" 참고: 기기 프레임 영상 + 이름 + 결과 한 줄 + 공개 링크, 카영은 엑셀 구김 샷 유지) → 비용 = 찢긴 종이 영수증(pricing.ts 숫자 그대로) → 도장 카드(단계 문구 ≤ 15자) → FAQ 4개(details, 접힘) → 30초 견적(마지막 화면이 퀴즈 카드라 텍스트만인 화면 없음) → 푸터.
- 영상: public/lp/go/video/<name>.{mp4,webm,jpg} (폰: dealer·setflow·thousand 390x844 녹화, naengkeep 540x1170 렌더 — CSS 가 aspect 360/780 cover 라 크기 무관; 브라우저: academy·dvia 960x600; 8–10s, 각 0.1–0.8MB). 녹화 하네스 C:\Temp\lp-v5
ec.mjs(라이브 공개 페이지만, 스크롤·'다음' 클릭만, submit 은 addInitScript 로 막음, 트래커 차단) → ffmpeg x264 crf30 / vp9 crf42. dealer 는 로그인 전 샘플 데이터라 "로그인 전 샘플 데이터" 라벨 필수. BAYADA 는 "개발·시연 서버" 라벨. DVIA(WebGL)는 swiftshader 플래그 필요.
- go-video.tsx: <source> 는 400px 근처에서만 붙임(preload none 만으론 일부 브라우저가 메타데이터를 받음) → 첫 로드엔 히어로 3개만. 보일 때만 play, 화면 밖 pause, reduced-motion 이면 일시정지 상태로 시작 + 재생 아이콘 보임(탭하면 재생; 2026-11-13 이전엔 포스터만이라 재생 수단이 없었음). 포스터는 next/image(지연 로드) — video poster 속성은 안 씀(즉시 로드돼서). 일시정지(WCAG 2.2.2)는 화면 전체가 버튼(.gv-tap, aria-label) + 작은 아이콘은 hover/focus/일시정지 상태에서만 보임(평소 안 보임, 2026-11-13 오너 "정지 버튼 보여서 지저분").
- CTA 스타일은 파란 button-primary 하나만(헤더 .header-contact 도 .go 범위에서 파랑). 쿠폰의 '자동으로 열기'는 조작 버튼이라 ghost.
- 링크는 공개 페이지만: apps 중 summary 에 "로그인 화면" 이 있는 관리자 앱은 릴 링크에서 뺌.

## 히어로 비주얼 규칙 (2026-11-13, 오너: "30초 견적 받기 버튼 아래 섹션 이상해")
- 이전(브라우저 BAYADA + 폰 2대 겹친 콜라주, 칼가는곳 검은 첫 프레임, 보이는 정지 버튼, 긴 캡션)은 '지저분'으로 폐기. **겹치는 콜라주 재도입 금지.**
- 지금: sage 패널 하나 + 폰 1대(GoHeroReel, go-video.tsx)가 실영상 3개를 순서대로 1회씩 재생 → 0.7s 크로스페이드, 아래 프로젝트 이름 탭(누르면 전환). 세로 폰 3개 나란히(옵션 b)는 390 폭에서 화면이 너무 작아 안 씀. 데스크톱은 왼쪽 카피 / 오른쪽 패널(max 520, 폰 262px)로 900px 높이 안에 들어옴.
- 히어로 클립은 **밝고 의미 있는 첫 프레임**만(현재 클립은 아래 "보여주기 순서"). 예전 hero-bayada/hero-knife/knife/bayada 영상은 2026-11-13 삭제.
ec2.mjs (pre 단계에서 시작 위치로 이동 후 녹화 구간 시작).
- 정직성 라벨은 그 클립에만: HeroClip.note 가 있는 클립이 보일 때만 탭 아래 한 줄(자리 고정이라 점프 없음). 공용 캡션("실제 사이트 녹화 …") 없음.
- 로드: 첫 화면에선 현재 클립만 소스, 재생 시작하면 다음 클립 소스를 붙임(preload auto). reduced-motion 이면 일시정지로 시작(재생 아이콘), 화면·이름 탭하면 재생.

## 보여주기 순서: UI 예쁜 것 먼저 (2026-11-13, 오너: "보여주기에 UI가 이쁜 건 냉킵, 셋플로우 이런 거잖아. 이쁜 UI 위주로 보여줘")
- **규칙(모든 광고 LP·포트폴리오 노출)**: 첫인상 자리(히어로·릴 맨 위)는 UI가 가장 예쁜 프로젝트. 업무 성과가 큰 프로젝트(카영 엑셀→웹, BAYADA 3개 앱)는 빼지 말고 아래로. 오너가 "안 예쁘다"고 한 것: BAYADA·칼가는곳·카영 화면. 예쁜 쪽: 냉킵·Setflow, 그다음 THOUSAND(따뜻한 진열장). 보령은 절대 안 씀.
- 지금 히어로 = 냉킵 → Setflow → THOUSAND. 릴 = 냉킵·Setflow·THOUSAND·DVIA·카영(구김)·BAYADA. 칼가는곳은 릴에서 뺌(램프 보드엔 그대로).
- 클립 출처: **naengkeep** = 테스터 빌드만 있어(공개 앱 없음, 운영 Firebase 라 로컬 실행 금지) D:\dev\personalridge-ai-app 의 실기기 에뮬레이터 캡처 1080x2400(build/fridge-installed, build/installed-picker(가장자리 6px 연두 테두리 크롭), build/emulator-preview, tmp/welcome-check)를 C:\Temp\lp-pretty
k
ender.mjs(Playwright 로 프레임별 transform/opacity → 540x1170 PNG → ffmpeg)로 팬·밀기·종이색 dip. 크로스페이드는 두 화면이 겹쳐 유령처럼 보여서 dip 사용. 750x1624 캡처는 DEBUG 리본·두부 글자라 쓰지 말 것. 라벨 "테스트 버전 화면". **setflow** = 라이브 녹화(C:\Temp\lp-pretty
ec.mjs): flt-glass-pane 대기 + 4.5s 후 기록 탭 → '월요일 상체' 루틴 편집에서 시작. 라이브 홈·커뮤니티는 실사용자 이름·사진이 보이므로 **녹화 금지**. Flutter 스크롤은 mouse.wheel 을 시간 기준으로(대기 루프로 돌리면 8초씩 걸림), 클릭 후 마우스를 치워야 툴팁이 안 뜸. **thousand** = 라이브 녹화, 밝은 상품 상세에서 시작(진열장·시트 첫 프레임은 어둡거나 흐림) → 뒤로 → 진열장 → 파이 시트. 라벨 "결제 없는 시연 버전"(배포본이 결제 없는 시연).
- 히어로 캡처 함정: #go-work-title 로 바로 scrollIntoView 하면 쿠폰 무대 veil 이 남아 회색으로 찍힘 → 쿠폰 '건너뛰기' 먼저.

## 폰트 = 페이퍼로지(Paperlogy), /lp/go 전용 (2026-11-13, 오너: "폰트를 페이퍼로지로")
- 출처: 공식 freesentation.blog/paperlogyfont → github.com/Freesentation/paperlogy v1.001 TTF, 저작권 PT&N(이주임·김도균), **SIL OFL 1.1**(상업 이용·웹 임베딩·서브셋 OK, 폰트 단독 판매 금지; Reserved Font Name 없음). 라이선스 사본 public/fonts/paperlogy/OFL.txt. 눈누 CDN 파일은 v1.0 재배포라 안 씀.
- 400/600/700/800 만 self-host. 무게별 2파일: core(이 LP 코드가 찍는 모든 글자 ≈ 870자, ≈44KB) + -ext(나머지 KS X 1001 한글, ≈84KB, unicode-range 로 한글만). go.css 에서 **ext 를 먼저, core 를 나중에** 선언 → core 가 먼저 쓰이고 ext 는 core 에 없는 글자(입력한 이름 등)가 나올 때만 받음. 첫 로드 폰트 합계 ≈175KB(4×core). 500/650/750 은 브라우저가 400/700/800 으로 매칭.
- **문구를 추가하면 core 재생성 필요**: C:\Temp\lp-heroont\subset2.py(files.txt = 글자를 모으는 소스 목록) → public/fonts/paperlogy/. 확인: C:\Temp\lp-hero\glyph.mjs <url> 가 퀴즈까지 innerText 를 돌며 core 에 없는 글자를 출력(지금 0). 빠지면 ext 가 받아지고 그 글자는 ext 로 렌더(깨지진 않지만 바이트 증가).
- .go 에만 font-family(--go-font) 적용, 워드마크(pluck®)는 Geist 유지, 쿠폰 코드는 Geist Mono 유지. 폼 컨트롤은 font-family: inherit.
- 캔버스 연출(쿠폰·도장 카드·영수증·엑셀 구김·봉투)은 paper/runtime.ts `pageFont()`("Paperlogy", 사이트 스택) + **`paperFontReady()` 후에 굽는다**(최대 3s, 넘으면 폴백으로 진행). fonts.load 샘플 텍스트는 일부러 라틴('PLK56') — 한글을 넣으면 ext 의 unicode-range 에 걸려 ext 까지 받음. 영수증·봉투는 늦게 뜨므로 이미 로드돼 있지 않을 때만 로드 후 다시 굽는다. 확인: C:\Temp\lp-hero\pcheck.mjs(폰트 요청을 막은 폴백과 나란히 비교).
- 헤드라인 자간: Paperlogy 800 은 -0.045em 이면 글자가 붙음 → -0.02em, 큰 숫자 -0.01em.

## 텍스트 밀도 규칙 (모든 광고 LP, 오너 승인 v5 기준)
- 섹션당 제목 1개(가능하면 14자 이하) + 보조 한 줄 최대 1개(30자 이하, 정보가 늘 때만). 설명 문단·스토리 문단·같은 주장 반복·긴 캡션 금지. 설득은 실화면 영상·큰 실제 숫자·종이 연출이 한다.
- 모바일 한 화면마다 시각 요소가 있어야 함(텍스트만인 화면 금지) → FAQ 같은 글 섹션은 접어서 짧게, 시각 섹션 사이에 둔다.
- 남기는 필수 문구(작게 .go-tiny 12px, 숨기지 않음): 동의 안내, 쿠폰 조건, (예시)/가상·샘플 데이터 정직성 라벨, "참고 범위 · VAT 별도".
- 측정: 페이지 innerText 단어 수(C:\Temp\lp-v5\snap.mjs). v4 902 → v5 약 300(퀴즈·폼·쿠폰 조건·푸터 포함). 새 LP 도 이 수준을 기준으로.

# /lp/go 할인권 봉투 이벤트: 10% 쿠폰, render(t) 씬, 4경로, 전체 화면 무대(sticky 핀·스크롤 당김·settle), 리드 연결(source.coupon), 오너 편집 상수 lib/coupon.ts

## 구조와 WHY (2026-11-13, 오너: "광고 들어와서 저런 이벤트 하고 10% 할인권 받으면 기분 좋잖아", 10% 오너 승인)
- 처음엔 페이지의 유일한 리치 모먼트였음 → 오너 "이런 연출 더 있어야 해" 후 같은 종이 세계로 4개 추가(아래 '/lp/go 종이 연출 4종'). 나머지 v4 수제 톤은 그대로 — 이벤트가 AI 티(글로우·반짝이·마스코트)를 다시 들여오지 않게 종이·잉크·사이트 토큰만. 소개 바로 아래(최근에 만든 것 위) sage 패널 섹션.
- 정직성: 모두 같은 10%, 추첨·확률·다른 상품·카운트다운 금지. 조건 문구·기간·퍼센트는 **lib/coupon.ts `COUPON`** 한 곳(오너 편집). validDays 와 terms 의 '30일' 문구를 같이 바꿀 것.
- 코드: 브라우저에서 1회 생성 `PLK-` + 6자(0/O/1/I/L 제외), localStorage `pluck_coupon_v1` {code, issuedAt}. 이미 있으면 봉투가 열린 상태로 시작 → 새로고침해도 같은 코드(파밍 방지). 서버는 **형식만** 검사(isCouponCode/isCouponIssuedAt) — 실제 할인은 계약 때 오너가 적용.
- 리드: go-quiz → QuoteLeadForm extra {coupon, coupon_issued} → submitGoInquiry 가 inquiries.source.coupon {code, issued_at} + message 첫 줄 "[10% 할인권 PLK-… · YYYY. MM. DD 발급]". Discord 필드 "🎟️ 할인권", 관리자 문의 상세 '유입 경로'에 '할인권' 행. jsonb 라 마이그레이션 없음. Lead 이벤트는 그대로, 공개 시 fbq trackCustom CouponOpened / gtag coupon_opened {path}(새로 발급될 때 1회, 전환 아님).

## 씬 구조 (app/lp/go/coupon/)
- scene.ts `pose(t)` 순수 함수: t 0→1 = 찢은 정도(손이 scrub), t=1 찢김(흔들림·종이 섬광·조각 낙하·봉투 squash), 1.22~2.5 쿠폰이 빠져나오고 봉투는 떨어졌다 뒤로 들어감, 1.0~3.6 veil, 2.5~3.05 쿠폰 위 빛 한 번, T_END 3.7. engine.ts 가 t 를 움직이고 **t 교차로** 소리(paper/sfx.ts WebAudio 합성)·진동을 낸다 → 손/자동이 같은 소리.
- 레이어: back 캔버스(그림자·뒷판) < 쿠폰 DOM(코드 선택·복사 가능) < front 캔버스(앞면·띠·조각). 쿠폰이 주머니를 완전히 벗어난 순간(cleared(): t 이전 구간 샘플링)부터 맨 앞 z — 봉투가 다시 올라와도 래치. veil 은 fixed z40, 무대는 veil 동안만 z41(data-lit) → 쿠폰만 밝게, 봉투는 brightness 필터로 살짝만 어둡게. veil 구멍을 크게 밝히면 '라디얼 글로우'로 보여서 0.34→0.5 로 약하게만.
- 찢긴 띠는 정면에서 보이는 그대로 그림: 폭은 항상 세로, 접힘(θ)·말림은 깊이 방향이라 단축·음영 + 손끝의 작은 종이 롤 + 집힌 파란 탭. 화면 평면에서 휘는 띠(처음 버전)는 종이로 안 읽혔음.
- 캔버스는 무대보다 96px 아래로 더 큼(BLEED) — 데스크톱에서 봉투가 떨어질 때 잘리던 문제. 캔버스·쿠폰은 섹션이 600px 안에 들어올 때 생성(lazy).
- 4경로+: 드래그(touch-action pan-y, 80% 넘기고 놓으면 완료, 찢긴 건 안 돌아감) / 세 번 탭(각 1/3, 탭 사이 정지 프레임 흔들림 0) / '자동으로 열기' / '바로 받기'(즉시 최종) / 화면 55% 이상 보인 채 7초 방치 → 탭 당김 1초 → 자동. 키보드: 무대 포커스 후 → 키 한 칸, Enter 자동. reduced-motion: 공개도 재생(1.6배속, scene 의 reduced 분기 = 흔들림·섬광·조각·veil·빛·회전 없음), 무대 진입 scale 없음. 소리는 첫 제스처 전엔 AudioContext 자체를 안 만듦.

## 전체 화면 무대 (2026-11-13, 오너: "스크롤 내리다가 지나칠 수 있으니까, 해당 영역 가면 저 쿠폰이 전체 영역으로 돼야")
- 뷰 3개(go-coupon.tsx View, 페이지 로드 때 한 번 정해 고정 — 무대 도중 쿠폰이 발급돼도 뷰가 바뀌면 안 되니까): **stage**(첫 방문) / **card**('건너뛰기' 누름, 또는 done 에서 '봉투 다시 뜯어 보기' = 인페이지 카드, 미개봉 + '열기'; 2026-11-13 부터 reduced-motion 도 stage) / **done**(localStorage 쿠폰 있음 = 작은 발급 쿠폰 카드, 봉투 없음). 서버는 stage 를 렌더하고 hydration 직후 useSyncExternalStore 로 교정(useLayoutEffect setState 는 lint react-hooks/set-state-in-effect 에 걸림).
- stage = .cpn-track(220svh) 안의 sticky .cpn-pin(100svh, z41 → 상단 바(z30)까지 덮음). 진입 중 veil 로 페이지 어둡게 + 시트 0.94→1 scale(레이아웃 안 바꾸는 transform 이라 엔진 relayout 없음). 고정 후 스크롤 0.04P~0.6P = engine.scrub(당김 t, 앞으로만, exp 이징 → 휠 계단도 손처럼, 눈금 틱/진동 동일, mode "scroll"). t=1 이후 찢김·공개는 시간 기반.
- **트랙 늘이기(WHY)**: scroll-jacking 없이 "공개 중엔 안 풀리고 1초 정지"를 만들려고, 공개+HOLD 1s 끝날 때까지 트랙 높이를 화면 아래쪽에서 계속 늘린다(y+2P 확보, 0.5P 단위). 화면 밖이라 점프 없음. 정지 끝나면 settleAt=현재 y 로 고정하고 트랙을 settleAt+0.75P+P 로 맞춤(줄어드는 것도 화면 밖). MAX_GROW 6P 안전 상한. 앵커(#quiz)로 이미 지나갔으면 settle 완료로 처리 → 핀이 다시 붙지 않음.
- settle: .cpn-done-wrap(done 패널)이 margin-top -75svh 로 트랙 마지막 SETTLE(0.75P) 구간에 겹쳐 있어 아래에서 올라오고, 핀 쿠폰이 그 .cp-static 의 실시간 rect 로 날아감(engine.settle, 캔버스 재그리기 없이 transform 만). s=1 에 핀 숨기고 static 보임(data-settled). 시트 배경·글·봉투는 s/0.22 로 빨리 사라져야 done 제목과 안 겹침. 스크롤 올리면 순수 함수라 거꾸로 재생.
- 무대에서 쿠폰은 공개 후 화면 폭 90%까지 커짐(engine present, 최대 1.3배) — 세로 폰은 봉투가 폭에 막혀(≈314px) 안 커 보였음. 데스크톱 maxEw 700.
- .cp-static 은 container-type inline-size + --cw:100cqw 라 글자가 카드 폭을 따라감 → 날아온 쿠폰과 바뀔 때 글자 크기 같음.
- 건너뛰기: card 뷰로(트랙 사라짐) + 섹션이 화면 위로 지나갔으면 그 위치로 즉시 스크롤(사용자 동작이라 허용), card 뷰 엔진은 7초 자동 열기 끔(idle:false).
- 확인되지 않음: 실제 iOS Safari·인스타 인앱 주소창 변화, 스크롤만으로는 소리·진동이 안 날 수 있음(제스처 필요; 무대를 손가락으로 끌어 스크롤하면 pointerdown 으로 unlock 시도).

## 확인 도구
- dev 에서만 `window.__coupon.seek(t, mode, nudge)` (프로덕션 번들에 없음). 레포 밖 C:\Temp\coupon-harness: `sheet.mjs <url> <WxH> <t,...|t n nudge> <out> [cols] [mode] [scale]`(CLIP=1 이면 무대만), `drive.mjs <url> [paths]` = hand,tap,auto,skip,idle,reduced 각각 새 컨텍스트 → 쿠폰 표시·localStorage·이벤트 큐·퀴즈 클릭 가능·새로고침 후 같은 코드.
- 전체 화면 무대: `stage.mjs <url> <WxH> <out> [cols] [scale]`(실제 스크롤 위치·시간으로 진입→당김→찢김→공개→settle→퀴즈 프레임 시트), `drive2.mjs <url> [scroll,drag,skip,returning,reduced,idle,auto,instant] [WxH]`, `jump.mjs <WxH>`(휠 60px마다 scrollY·done 카드 위치 점프 검사).
- 이 레포는 다른 세션이 dev 서버(3107)를 띄워둘 때가 있음 — 새 next dev 는 "Another next dev server" 로 실패하니 그걸 쓴다.

# /lp/go 종이 연출 4종: 견적 영수증·진행 도장 카드·엑셀 구김·봉투 봉하기, 공용 paper/ 모듈, dev 하네스 /lp/go/lab

## 구조와 WHY (2026-11-13, 오너: "잘했네, 이런 연출 더 있어야 해. 그래야 랜딩이지")
- 공용 모듈 **app/lp/go/paper/**: ease.ts(구간 이징·ring 감쇠사인·rng), draw.ts(종이 섬유·손때 테두리·rubberStamp 잉크 마모·나무 도장 makeStampTool/drawStampTool·drawInk 번짐), stamp.ts(도장 한 번 = stampPose(s), 연속 도장 = carryPose), sfx.ts(쿠폰 소리 + 프린터·도장·구김·접기·보내기), runtime.ts(whenNear lazy·Loop·prefersReduced). 봉투 쿠폰도 이걸 씀 → **새 연출은 여기 헬퍼를 쓰고 복제하지 말 것**.
- 모두 render(t)/pose(p) 순수 함수 + 교차 시 소리·진동(8ms / 큰 비트 [20,30,40] + 흔들림), dev 전용 window 훅(__receipt/__stamps/__crumple/__seal, 프로덕션 번들에서 제거 확인).
- **견적 영수증**(receipt/): /lp/go 에서만 QuoteResultCard 대신(다른 LP 퀴즈는 그대로). 줄 = pricing.ts 값 그대로(유형 기본·화면 배수·기능 가산·디자인 배수), 합계 = estimate() → 서버가 다시 계산하는 값과 같음. 쿠폰이 열려 있으면 '합계 → 할인권 −10%(정확히 10%, 반올림 안 함) → 할인 적용 예상 금액'. 숫자는 DOM(선택 가능), 종이·프린터·도장은 캔버스. trackQuoteResult 는 GoReceipt 가 대신 호출. 레이아웃은 최종 높이를 처음부터 잡아 둠(아래 폼이 안 밀림). 도장은 금액을 가리지 않게 쿠폰 줄 아래 비워 둔 칸(padding-bottom 46px)에 찍힘. 소리: 퀴즈 클릭(onPointerDown)에서 unlockSound.
- **진행 도장 카드**(stamps/): STEPS 에 label/when. when 은 config.ts 의 REPLY_PROMISE/PLAN_PROMISE 에서 잘라냄 → 문구를 바꾸면 도장도 따라감(정규식이 안 맞으면 when 이 빠짐). 상자가 화면 82% 선을 지나면 찍힘(앞으로만). 연속 도장은 **손 하나가 도장을 옮기는 carryPose**(0.36s 간격) — 따로 떨어뜨리면 도구가 2~3개 동시에 떠서 '손이 여러 개'로 보였음. 핀(sticky) 안 씀: 읽는 속도(≈450px/s)에선 전부 화면 안에서 찍히고, 아주 빠른 훑기(≈1300px/s)면 4·5번은 화면 밖에서 찍힘(알려진 한계).
- **엑셀 → 실제 화면**(crumple/): 카영 스토리 main 샷만(Story.crumple). 출력물 = 가상 행 + '예시 · 가상 데이터' 도장(모서리, 펜 자국과 안 겹치게). 9x6 메시 아핀 텍스처 매핑 + 면별 법선 음영. 회전은 당김(pull)을 따라가야 함(일찍 돌리면 넓은 시트가 프레임 밖으로 크게 휘둘림). 핀 없이 스크롤 진행도(스크린샷 top 80%→25%)를 exp 로 따라감(양방향). 캔버스는 pointer-events none(옆 텍스트 링크 클릭 막지 않음 확인), 탭은 .shot-stage 에서. 손그림 마크는 data-covered 동안 숨겼다가 드러난 뒤 그려짐.
- **봉투 봉하기**(seal/ + go-success.tsx): QuoteLeadForm 의 success 렌더 안에서만 마운트 = 서버가 success 를 돌려준 뒤에만. 시트에 방문자가 입력한 이름·연락처(가운데 마스킹)·메모·유형·쿠폰. 무대와 감사 문구가 같은 grid 칸 → 봉투가 나간 뒤 무대 높이가 문구 높이로 줄어듦(점프 없음). 실패 응답이면 봉투 없음(확인함).

## 확인 도구 (레포 밖 C:\Temp\lp-moments, NODE_PATH 대신 lib.mjs 가 레포 playwright/sharp 사용, 트래커 차단)
- 시트: receipt-sheet.mjs / stamps-sheet.mjs / crumple-sheet.mjs `<url> <WxH> <out>`, seal-sheet.mjs `<base> <WxH> <out>`(lab 폼 → mock 전송).
- 경로: receipt-drive.mjs(auto,hand,skip,reduced,nocoupon + 폼 입력만, 제출 안 함), stamps-drive.mjs(scroll,tap,skip,reduced; WAIT=200 이 읽는 속도), crumple-drive.mjs, seal-drive.mjs(auto,tap,flick,reduced,fail), record.mjs `<url> <dir> live|lab`.
- **/lp/go/lab** = dev 전용(프로덕션 404 확인) 실제 QuoteLeadForm + mock action(?fail 이면 에러). 실제 문의를 보내지 않고 성공 연출 확인용.
- 함정: 퀴즈 테스트에서 #quiz 로 바로 scrollIntoView 하면 쿠폰 무대를 스크롤로 통과하며 쿠폰이 열림(기존 동작) → 쿠폰 없는 경우는 무대의 '건너뛰기'를 먼저 누를 것. Windows 에서 python open('w') 는 CRLF 로 씀 → newline='
'.
- 확인 못 함: 실제 기기 소리·진동 체감, 스크롤만으로는 제스처가 없어 구김 소리가 안 날 수 있음(크롬 정책), 실제 서버 성공 응답에서의 봉투(mock 으로만 확인).

# /lp/go v6 연출 5종: 히어로 숫자판(split-flap)·파쇄기·램프 보드·펀치 카드·작업 지시서 서명, 페이지 전체 연출 기획

## 구조와 WHY (2026-11-13, 오너: "좀 더 연출 기획을 넣어줘. 부족해 아직." + 외부 마케터 "바보도 설득될 정도로")
- 기획서: discord-codex-bridge data/outputs/1526768620972019765/2026-11-13T05-35-45-086Z/연출기획서.md. 스크롤 전체 = 의심→증거→혜택→확신→행동. 강약 배치(큰 비트 섹션 사이에 소리 없는 쉼 섹션)와 섹션 사이 '바통'(앞 장면의 마지막 움직임 방향·소리 꼬리가 다음 장면으로)을 타이밍으로만 구현 — 섹션 사이 장식 애니메이션 추가 금지(일괄 페이드업 규칙).
- 순서: 히어로(숫자판) → 쿠폰 → **파쇄기**(shred/) → 최근에 만든 것 → **램프 보드**(lamps/) → 비용 표 → 도장 → FAQ → 퀴즈(**펀치 카드**, punch/) → 영수증 → **작업 지시서**(sign/) → 폼 → 봉투. 전부 paper/ 공용 모듈(ease·draw·stamp·sfx·runtime) 사용, 소리는 sfx.ts 에 추가(sfxFlap, shredHum/sfxChew/sfxBite/sfxSwallow/sfxMotorOff, sfxRelay/sfxEmboss, sfxPunch, sfxScribble).
- **숫자판**(flap/go-flap.tsx, GoFlapStats 가 dl.gh-stats 를 대체): DOM 날개(transform 만 매 프레임). 서버는 최종 숫자를 렌더하고, 로드 때 각 모듈이 드럼을 **한 바퀴(10장) 돌아 같은 숫자로** 돌아옴 → 하이드레이션 깜빡임 없음·JS 없어도 정답. 탭 = 다시(소리 O, 로드 때는 제스처 전이라 무음). 키보드 경로 없음(장식이라 포커스 대상 아님). 히어로 규칙대로 기존 숫자 자리·크기만 바뀜.
- **파쇄기**(shred/): 290svh(모바일 270) 트랙 + sticky 100svh 핀, 섹션 안에서만 sticky. p 는 앞으로만 + exp 스무딩. 3장(300만/1,200만/3,000만, 경쟁사 이름 없음, (예시) 도장) → 띠 14줄(텍스처 조각 체인: 말림=길이²에 비례하는 각도, 비틀림=|cos| 폭 단축+음영) → 철망 통 더미. 마지막 PLUCK 견적서는 트레이에 **뒷면으로** 있다가 뒤집히며 건네짐(자체 시계 land, 스크롤과 무관하게 착지) — 미리 보이면 공개가 약해서. 착지 때 뒤 책상을 페이지색으로 씻어냄(어두운 veil 은 캔버스 가장자리 박스가 보여서 안 씀). 견적서 항목·합계 = pricing.ts + estimate()(예시 답: 쇼핑몰·6~15개·회원·결제·관리자·기본형 = 590만~1,300만). 캔버스 전용이라 스크린리더용 go-sr 표를 같이 둠. 스킵 = 시작 시 트랙 top<0 이거나 트랙을 완전히 지나감(앵커) → 최종.
- **램프 보드**(lamps/): 램프 수 = live 프로젝트 수 = 히어로 '지금 접속 가능' 숫자. **보령은 21에 포함**(실제 라이브)이라 램프는 켜되 테이프는 "고객사 · 이름 비공개", 링크 없음, 이름은 클라이언트에 안 내려감(page.tsx 에서 마스킹). 이름은 lib/portfolio.ts `name`. 램프 = 투명 button(키보드 OK). 7초 방치 = 첫 램프 라벨 자동 인쇄. 위에서 내려와 보이면 점등 체이스, 아래서 올라오면(IO entry top<0) 전부 켜진 상태.
- **펀치 카드**(punch/): go-quiz 에서 quiz.step·draft 만 읽음(퀴즈 로직 변경 없음). answered = draft.kind 있으면 step-1, 없으면 0(restart = 새 카드). 뒤로 가기는 구멍 유지(답이 남아 있으니까). 진행 막대·n/5 는 .go-quiz 안에서 sr-only 로만 숨김(공용 QuizQuestions 는 그대로, 다른 LP 영향 없음).
- **작업 지시서**(sign/): 법적 효력 없는 '재미 서명'(문구에 명시, 계약이라 부르지 않음). 금액은 영수증과 같은 계산(estimate − 정확히 COUPON.percent). 꾹 누르기 1.3s, 떼면 멈추고 이어짐, 완료 → 확인 도장 → 0.6s 정지 → #apply 로 스크롤 + #go-name 포커스(폼 없으면 메일 버튼). '서명 없이 입력하기' 버튼 = 같은 이동. 서명 곡선은 시드 고정 가짜 필기체(방문자 이름 아님), 데스크톱에서 폭 360 상한.

## 확인 도구 (레포 밖 C:\Temp\lp-v6, lib.mjs = lp-moments 것 복사, 트래커 차단)
- dev 훅(프로덕션 번들 제외): __flap.seek(t) / __shred.seek(p, land, motor) / __lamps.seek(t, [lamp, tapAt]) / __punch.seek(t, hits[], caret) / __sign.seek(h, since, held, clock).
- 시트: flap-sheet / shred-sheet(+shred-zoom) / lamps-sheet / punch-sheet / sign-sheet `<url> <WxH> <out>`, DPR=2 기본. 경로: flap-drive, shred-drive `<url> [scroll,tap,idle,skip,reduced] [WxH]`, lamps-drive(+lamps-skip = 위로 휠), punch-drive, sign-drive(hold,partial,keyboard,plain,reduced → #go-name 포커스 확인).
- 폰트: 새 문구를 넣은 파일은 C:\Temp\lp-heroontiles.txt 에 추가 후 subset2.py → out2 → public/fonts/paperlogy. v6 에서 6개 파일 추가(core 870→873자).
- 함정: shred 의 skip 은 "멀리서 앵커 점프 후 중간으로 돌아오기"에서 처음엔 새로 갈리던 버그가 있었음 → 시작 시 top<0 = 아래서 옴. 프레임 시트에 Next dev 'N' 배지가 보이는 건 dev 서버라서(프로덕션 없음).

# /lp/go 실기기 함정: 동작 줄이기(reduce) = 조용한 버전, 터치 탭은 click, 재방문 봉투, 소리 unlock, 터치 재현 하네스

## 왜 "영상처럼 안 된다"였나 (2026-11-13, 오너: "내가 사이트에서 직접 동작할 때는 왜 펀치기나 너가 영상에 보여준 대로 안 되는 거지?")
- 오너 PC(이 호스트) 실측: Windows '애니메이션 효과' 꺼짐(SPI_GETCLIENTAREAANIMATION=False) → Chrome/Edge 가 prefers-reduced-motion: reduce. 원격 데스크톱·성능 옵션 PC, Android '애니메이션 효과 제거'/배율 0 도 같음. 예전 reduce 경로가 전부 '최종 상태로 건너뜀'이라 페이지 전체가 정지 화면이었음(펀치는 구멍만, 봉투는 카드, 파쇄기 트랙 없음, 영상 포스터만). 우리 검증은 늘 no-preference 라 못 봄.
- **규칙(모든 연출)**: reduce = '조용한 버전'. 흔들림·섬광·조각/칩 낙하·큰 비행·도장/펀치 도구·튕김만 뺀다. 손 조작(당기기·펀치·누르기·스크롤 스크럽)과 순서(점등·도장·인쇄)는 그대로, 짧은 opacity/제자리 변화로. **reduce 에서 최종 상태로 점프하는 코드 금지.** stampPose(reduced) 는 도구 없음 + 잉크 spread 만.
- 재방문: localStorage 쿠폰이 있으면 done 카드라 봉투가 다시 안 나옴(녹화는 늘 새 컨텍스트) → done 패널에 '봉투 다시 뜯어 보기'(replay, 같은 코드라 파밍 방지 유지).
- 배포·캐시는 원인 아니었음(라이브 = 최신 커밋 확인법: curl HTML + gh api deployments).

## 터치 함정
- 핀/스크롤 무대 위의 '탭'은 **click** 으로 받는다. pointerdown 을 탭으로 쓰면 스크롤하는 손가락이 닿자마자 발동(파쇄기가 첫 터치에 자동 재생으로 바뀌던 버그). 드래그는 pointer* + touch-action 으로.
- touch-action: none 은 꼭 필요한 작은 영역만(서명 패드). 세로로 당기는 종이(영수증)는 pan-down = 손가락 아래로 = 당김, 위로 = 스크롤.
- 터치 pointerdown 은 사용자 활성화가 아님(HTML: pointerup/touchend/click/keydown) → paper/sfx.ts 가 그 이벤트들에서 전역으로 unlock/resume 재시도. 스크롤만 한 방문자는 여전히 무음(정책).
- 관성 스크롤 중 탭은 스크롤만 멈추고 click 이 안 됨(플랫폼 동작, 버그 아님) — 하네스에서도 재현되니 탭 전에 정지 대기.

## 터치 재현 하네스 (레포 밖 C:\Temp\lp-touch, lib.mjs = 레포 playwright/sharp)
- openMobile: Android UA·isMobile·hasTouch·DPR3·384x780, submit 은 init script 로 차단, 트래커 차단. 스크롤은 CDP Input.dispatchTouchEvent 드래그(swipe/swipeTo; fling 생김). **Input.synthesizeScrollGesture 는 headless 에서 스크롤 안 됨.** motion() = 스크린샷 2장 픽셀 차이로 '움직였나' 측정.
- probe.mjs <url> motion|reduce <prefix> (10개 연출 순회), desk.mjs(1440 휠·클릭·mousedown), sign.mjs(서명 이벤트 타임라인), replay.mjs(재방문 봉투·reduce 영상 탭), rec.mjs(터치 점 표시 녹화 → ffmpeg mp4). 결과·진단: discord-codex-bridge data/outputs/1526768620972019765/2026-11-13T07-18-57-411Z/diagnosis.md.
- 확인 못 함: 실제 삼성 설정·진동·소리 체감, 삼성 인터넷·카카오 인앱·iOS 의 pan-down/길게 누르기 차이, 실제 서버 성공 후 봉투.

# 견적서·계약서(documents): 0005/0006/0007 마이그레이션, 계약서 문구 수정 제안·확인(document_revisions), /d/[token] 공개 서명, 열람 비밀번호(보낸 날짜) gate, 결제 조건 500만원 규칙, 계약서 에디터(Tiptap↔light markdown: 서식·정렬·중첩 목록·찾기·조 번호 정리·붙여넣기), 계약서 템플릿 4종(options.template), 별첨 프리셋, 복사 작성, 안별 견적(A안/B안 quote_options), 서버 PDF(@sparticuz/chromium), 픽스처 e2e, 입금 계좌·사업자등록증·통장 사본(0011), 견적서 업태·종목·예상 기간·기본 견적 조건(0013)

## 구조와 WHY (2026-11-30, 오너: "견적서·계약서 작성, QR 열람, 서명, 프린트")
- 테이블: documents / document_signatures(감사 기록, admin 은 select·insert 만) / document_events(열람·서명·PDF 기록 = 레이트 리밋 기준) / document_settings(1행: 공급자 정보·도장 경로·기본 선금%/하자보수/법원) / document_counters. 기존 테이블은 안 건드림 → activity_log.entity 에 'document' 를 추가하지 않고 document_events 로 따로 기록.
- **DB 트리거가 규칙의 진짜 강제**: 번호(insert 시, 새 버전은 번호를 들고 와서 version+1). **0008 부터 번호 = PQ26-7K3X-9M2A / PC26-…**(오너: "일련번호가 너무 단순해, 영어 숫자 섞어서"; 순번은 발행 건수도 드러냄): 0/O/1/I/L 뺀 31자, 글자·숫자 둘 다 포함, 다른 문서와 절대 안 겹침(documents_random_number 루프). 이미 보낸/서명한 옛 Q-2026-000n 은 그대로(인쇄·해시·고객이 앎), 미발송 draft 만 0008 이 새 번호로 바꿈. 픽스처 저장소도 repo.ts randomDocumentNumber 로 같은 모양. document_counters 는 안 씀(남겨 둠), draft 아닐 때 내용 컬럼 변경 금지, signed→void 만 허용, signed_at/content_hash 고정, 서명된 문서 delete 금지. 수정 = '새 버전 만들기'(복사 draft + 옛 것 void + superseded_by). 단 0007 부터 보낸 계약서 **본문 문구**는 서명 전까지 제안·확인으로 고칠 수 있음(아래 섹션).
- 관리자 문서 기능만 **서버 액션**(_app/documents-actions.ts, getAdmin 재검사 + 세션 클라이언트 RLS) — 다른 CRM 처럼 브라우저 직접 쓰기가 아님. 이유: 합계·공급자 스냅샷·도장 복사·버전 체인을 서버에서 계산해야 하고, 같은 코드가 픽스처 저장소에도 돌게 하려고. 캐시는 useQuery(["documents"]), realtime 구독 없음.
- 공개 /d/[token]: 토큰 192비트(DB default, base64url 32자). anon 정책 없음 → 서버가 토큰 검증 후 service role(lib/documents/repo.ts publicRepo). draft·없는 토큰은 같은 "찾을 수 없어요"(열거 방지). noindex 메타 + X-Robots-Tag + Referrer-Policy no-referrer(next.config headers), robots disallow /d/, **Analytics·SourceTracker 에서 /d/ 제외**(토큰이 Meta/GA 로 새지 않게).
- 서명: expectedHash(페이지 렌더 때 계산한 sha256) 를 같이 보내 서버가 재계산 비교 → 내용이 바뀌었으면 거부. PNG 매직/IHDR/크기·300KB 검사, Storage document-files/signatures/<id>/client-*.png, 조건부 update(status in sent,viewed). 첫 열람·서명 시 Discord(DISCORD_WEBHOOK_URL, 문의와 같은 채널). 열람 기록은 after().
- 공급자 도장은 설정에 1회 등록 → **발송 시 문서별로 복사**(provider-*.png) + provider 서명 행. 설정을 바꿔도 보낸 문서는 그대로(documents.provider 스냅샷).

## 열람 비밀번호 gate (2026-11-30, 오너: "비밀번호로 날짜를 입력하게, 20261130처럼")
- **계약서 규칙 (2026-12-02, 오너: "계약서는 사업자번호 앞자리와 전화번호 끝 4자리")**: 계약서에 사업자번호 10자리 + 연락처(숫자 4개 이상)가 있으면 비밀번호 = 사업자번호 앞 3자리 + 연락처 끝 4자리(7자리). 하나라도 없으면 보낸 날짜. 규칙은 계산식이라 이미 보낸 계약서에도 즉시 적용됨(전에 받은 쿠키는 무효 → 다시 입력). 게이트 mode "contract"(7자리 입력칸).
- **0009 (2026-12-01, 오너: "계약서는 날짜로, 견적서는 고객 사업자번호로")**: 견적서에 documents.recipient_business_number 가 숫자 10자리면 비밀번호 = 그 10자리(하이픈 무시), 아니면 예전처럼 보낸 날짜. 계약서는 항상 날짜. 규칙은 format.ts passcodeKind/passcodeHint/documentPasscode 한 곳 → page·/pdf·unlock·서명 액션이 자동으로 따라옴. 게이트는 mode prop 으로 문구·자리수만 바꿈(문서 내용은 여전히 없음). unlock 은 숫자만 남겨 10자리까지 받음. 사업자번호는 발송 후 별도 트리거로 동결(0007 가드 함수는 안 건드림), 견적서 인쇄본 받는 쪽에 "사업자번호" 줄로 표시. **계약서도 같은 칸 사용(2026-12-01, 오너: "계약서에는 고객사 사업자번호가 있어야")**: 관리자 입력칸은 견적·계약 공통, 계약서 갑(발주자) 서명 블록에 "사업자번호" 줄이 항상 나옴(비면 빈 줄 = 손으로 채울 칸, 을 블록과 대칭). 계약서 비밀번호는 여전히 날짜. 계약서 만들기는 copyContent 로 견적서의 번호를 가져옴. 발송 전 draft 에 번호를 넣었다 빼면 비밀번호도 바뀜 → 링크 복사 메시지가 항상 현재 규칙을 같이 적음.
- 비밀번호 = **sent_at 의 KST 날짜 YYYYMMDD** (미발송이면 issue_date). 저장하는 비밀이 아니라 규칙(format.ts documentPasscode) → 오너가 "보낸 날짜 8자리예요"라고 말할 수 있게. 발송 버튼을 누른 날이 기준이라, 다음 날 전달하면 받은 날짜가 아니라 **보낸 날짜**를 알려줘야 함.
- **보안 한계(중요)**: 날짜 코드는 그 자체로 약하다(추측 범위가 좁음). 보호는 192비트 토큰과 **합쳐서** 생긴다. 주로 막는 것은 링크가 전달·유출됐을 때 다른 사람이 여는 경우. 그래서 레이트 리밋이 핵심: 문서+IP 당 오답 5회/10분 → "잠시 후 다시 시도"(정답도 거부).
- 오답 기록 = document_events kind **'sign_failed' + detail.reason='passcode'**. 0005 의 kind check 를 안 바꾸려고(새 kind 없음). 그래서 서명 레이트 리밋(isRateLimited 'sign')은 passcode 실패를 빼고 센다. 관리자 기록엔 "비밀번호 오류"로 표시.
- 통과하면 httpOnly·Secure·SameSite=Lax 쿠키 pluck_doc_gate, **path=/d/<token>**(토큰별, /pdf·서버 액션 포함), 값 = exp.HMAC(token+code+exp, 렌더 시크릿), 30일. 다른 문서 링크엔 안 통함.
- 게이트는 page·/pdf 라우트·signDocument 액션 셋 다 검사. 게이트 HTML 에는 문서 데이터가 없음(메타 title 은 고정 "문서 확인"). 열람 집계·첫 열람 Discord 알림은 게이트 **통과 후** 렌더에서만 → 게이트만 본 방문은 view 0.
- 서버 PDF 는 쿠키가 아니라 기존 ?render 티켓으로 Chromium 이 연다(/pdf 라우트가 쿠키 확인 후 티켓 발급). 쿠키 없이 /pdf → 303 /d/<token>. 관리자 미리보기·/api/documents/[id]/pdf 는 영향 없음.
- 관리자: 발송 직후 다이얼로그 + 문서 보기 카드에 링크·QR·"열람 비밀번호", "링크 복사"는 "견적서 링크: …\n열람 비밀번호: … (보낸 날짜 8자리)" 메시지를 복사.

## 결제 조건 규칙 (2026-11-30, 오너: "500만원 미만은 선금 100%. 70대30, 50대50 조율 가능")
- 기준 = 공급가(VAT 별도) subtotal. < 5,000,000 → "계약 시 개발비 전액(100%) 선금 지급", 이상 → 50/50. 견적 편집기 select [자동/100/70·30/50·50/직접 입력], 텍스트 직접 고치면 '직접 입력'.
- 선택은 견적서 options.payment_plan + options.deposit_percent 로 저장(saveDraft 가 서버에서도 auto 를 재적용). options 가 없는 옛 견적은 문구로 추정(planOf): 빈 값·자동 문구·**옛 기본 문구 "계약 시 선금 N%, 검수 완료 후 잔금 M% (세금계산서 발행)"는 '자동'으로 간주** → 그 견적을 열어 저장하면 금액 기준 문구로 바뀐다(Q-2026-0001 이 해당될 수 있음).
- 계약서 만들기: deposit = 견적 options.deposit_percent → 문구 파싱 → 금액 규칙 순. settings.deposit_percent(기본 50) 는 견적 없이 만드는 계약서용으로만 남음 → DB 기본값 50 은 규칙의 "이상 50/50"과 같아서 기본값 변경 마이그레이션은 안 만듦(0006 은 안별·별첨용).
- template.ts 대금 조항(sw/web/change 공통 paymentItems): 100% 면 잔금 문장 없이 "전액(100%)…선금으로 계약 체결일로부터 7일 이내", 해지 정산도 "이미 지급된 대금을 정산"으로 바뀜. 0% 는 검수 후 일시불(선금 착수 문장 없음). 유지보수 템플릿은 선금 대신 월 유지보수료.
- 2026-11-30 의 24개조 단일 템플릿은 2026-12-01 템플릿 라이브러리로 바뀜(아래 "계약서 템플릿 4종"). 이미 만든 계약서 본문은 안 바뀜(새로 만들 때/템플릿 넣기 때만). paper.tsx 기간 폴백은 조 번호 대신 "본문 계약 기간 조항에 따름".

## 계약서 에디터 = Tiptap, 저장은 light markdown 그대로 (2026-11-30, 오너: "계약서는 글 쓸 때 에디터가 있으면 좋겠다")
- **저장 형식은 HTML 이 아니라 기존 light markdown** (문법 정의 = lib/documents/rich.ts). 이유: 인쇄 렌더러(components/documents/body.tsx, React 텍스트 = escape)가 유일한 진실, 기존 본문·템플릿이 그대로 렌더, body_format 플래그·HTML sanitizer 불필요. 버린 대안: sanitized HTML + body_format(렌더러 2개, 허용목록 유지 부담).
- 문법(원본 정의 = rich.ts 머리 주석): `## 조항 제목`, 한 줄 = 한 문단, `1. `(번호가 안 이어지면 새 목록), `- `, `| a | b |` + `| --- |`(첫 줄 머리글), `---pagebreak---`, 백슬래시 이스케이프(\ * | . ) # - · _ =). **2026-12-01 추가(오너: "에디터가 너무 기능이 없는데")**: `**굵게**` `*기울임*` `__밑줄__` `==형광펜==`(짝 없는 표시는 글자 그대로), `-> 글` 오른쪽 / `-> 글 <-` 가운데(최상위 문단·조항 제목만), 줄 앞 2칸 = 하위 목록(3단계, 인쇄 번호 1. → 가. → 1), 글머리 · → – →·, 저장은 숫자 그대로), `***` 구분선. 표 셀은 문단 1개, 목록 항목은 문단 1개 + 하위 목록(Tiptap listItem content "paragraph list*") → 에디터 ↔ markdown 무손실. `*` 는 글자에서 항상 이스케이프, `_`·`=` 는 표시와 붙을 수 있는 곳(런 양끝·같은 글자 옆)만 이스케이프(a_b 는 그대로).
- 테스트 = 레포 `npm test`(test/rich.test.mjs 문법·이스케이프·정렬·중첩·표·조 번호, test/contract-templates.test.mjs). test/ts-resolve.mjs(--import) 가 확장자 없는 import("./format")를 .ts 로 풀어 줘서 node --test 가 lib/*.ts 를 바로 import 함. 예전 jiti 하네스 C:\Temp\pluck-docs2\rich-test.mts 도 통과.
- 서버 sanitize = saveDraft 의 normalizeRich(parse→serialize): 허용 노드 외에는 안 남음. 에디터 스키마도 허용목록(StarterKit strike/code/link/hardBreak/blockquote 끔, 형광펜 Mark·textAlign 전역 속성은 직접 만든 확장 — 패키지 추가 없음) → 붙여넣기도 걸러짐. 붙여넣기 전처리 components/documents/rich-paste.ts: h1·h3~h6 → 조항 제목, Word 가짜 목록(mso-list levelN)·구글 문서 aria-level·ul 안 ul → 진짜 중첩 목록, 셀·항목 안 여러 문단은 공백으로 합침, colspan 제거, br → 공백. 배경색 span(구글·워드 형광펜)은 형광펜(transparent/흰색 제외).
- **옛 본문 호환 근거(WHY)**: 예전 직렬화는 `*` 를 항상 이스케이프했고 줄 앞 공백·`***`·`-> `·`__`/`==` 짝을 만든 적이 없어서, 새 문법을 더해도 이미 서명된 본문 렌더가 안 바뀜. 단 사람이 예전에 `__x__`·`==x==` 나 `-> ` 로 시작하는 문단을 직접 쳤다면 이제 서식으로 보임(가능성 낮음). 구분선을 `---` 대신 `***` 로 고른 것도 같은 이유(예전 `---` 문단은 그대로 문단).
- 에디터 기능: 굵게/기울임/밑줄/형광펜(Ctrl+B/I/U, Ctrl+Shift+H), 정렬(목록·표 안에선 비활성 — 저장 형식이 최상위 문단·제목만 정렬을 가짐), 번호/글머리(Ctrl+Shift+7/8), 들여쓰기·내어쓰기(Tab/Shift+Tab, 3단계에서 Tab 은 삼킴), 표(+행 +열 −행 −열 머리글 행 표 삭제, 8열 상한), 구분선, 페이지 나눔, 조 번호 정리, 변수 넣기, 찾기·바꾸기(Ctrl+F, ProseMirror 데코레이션 하이라이트), 실행 취소/다시, 글자 수·조항 수, 전체 화면(Esc). 폰(≤640)은 툴바가 한 줄 가로 스크롤(자기 상자 안).
- **변수 넣기 = 넣는 순간 지금 폼 값을 글자로 넣음**(플레이스홀더 저장 안 함): 저장 형식·해시·서명 흐름을 안 건드리고, 고객이 보는 본문이 곧 계약 내용. 값이 나중에 바뀌면 다시 넣어야 함(템플릿 다시 넣기와 같은 원리).
- **조 번호 정리 = rich.ts renumberArticles**: `## 제N조` 제목을 1부터 다시 매기고 본문 "제N조"를 같은 표로 한 번에 치환(연쇄 치환 없음). 제목이 아니었던 번호, 「법령」 제N조·…법/령/규칙/약관/원계약 제N조 는 그대로. 같은 번호 제목이 둘이면 참조는 첫 번째로. "제M항"은 안 건드림.
- 함정: Tiptap useEditorState 는 첫 트랜잭션 전 null → 툴바가 빈 줄(isActive 직접 호출로 폴백). 공개 /d 다이얼로그의 `.docv-sign h2`(20px)가 에디터 조항 제목까지 키웠음 → `.docv-rev-editor .rich-content h2` 로 되돌림. 다이얼로그 폼이 grid 라 `.docv-rev-editor{min-width:0}` 이 없으면 폰 한 줄 툴바가 다이얼로그를 넓힘. 전체 화면은 position:fixed(다이얼로그 top layer 안에서도 뷰포트 기준), Esc 는 window capture 로 잡아 다이얼로그가 같이 닫히지 않게 함. 찾기 바는 setState-in-effect 린트 때문에 doc 을 state 로 받고 matches 는 useMemo. 페이지 나눔 삽입 직후 NodeSelection 이라 타이핑하면 나눔이 지워짐 → 삽입 후 다음 문단으로 커서 이동. 빈 목록 항목 "- " 는 직렬화 때 버림(다시 읽으면 문단 "-"). 툴바 활성 버튼은 흰 글자(정상).

## 계약서 템플릿 4종 = lib/documents/template.ts (2026-12-01, 오너: "통상적으로 개발사가 쓰는 형식으로 템플릿화")
- sw 소프트웨어 개발 용역(기본, 33개조: 단계별 산출물 표·확인 5영업일·침묵=확인, 요구사항 확정 시점·변경 절차, 디자인 수정 N회, 결함 등급 치명/주요/경미 검수, 오픈·안정화 14일, 관리자 교육 1회, 소스코드·계정 인도, 서버·외부 비용 갑 부담, 하자보수·제외, 유지보수 별도, 저작인격권 불행사·포트폴리오(거부 시 비공개), 개인정보 처리 위탁(「개인정보 보호법」 제26조), 지체상금 0.1%/상한 10%, 배상 상한 계약 금액, 해지 정산) / web 웹사이트·앱 제작 간단형(18) / maintenance 유지보수·운영(18: 월 유지보수료, 긴급·일반·요청 응답표, 월 포함 작업 시간 넘으면 유상, 1년 자동 갱신, 배상 상한 = 직전 3개월분) / change 기능 추가(변경) = 원계약 부속 합의서(12). 과기정통부 SW 표준계약서·공정위 표준하도급은 **구조**만 참고, 문장은 새로 씀. 법률 전문가 검토 권장 노트 유지.
- 조항 = key 달린 배열 → 마지막에 번호. 본문 참조는 `{{acceptance}}` 처럼 key 로 쓰고 build() 가 "제N조"로 바꿈(모르는 key 면 throw) → 조를 넣고 빼도 참조가 안 깨짐. 항 번호는 조 안에서 이어짐(표 뒤 목록은 3. 부터). "제5조 제3항" 같은 **항 참조는 고정 숫자** → 그 조의 항 순서를 바꾸면 같이 고칠 것(테스트가 없는 항 참조를 잡음).
- 출력은 RichBlock → serializeRich 라 normalizeRich(src)===src 가 구조적으로 보장. test/contract-templates.test.mjs = 4종 × 선금 100/70/50/0 × 계좌 유무 × 하자보수 3/0: 무손실, 모든 "제N조"가 존재, {{key}} 가 의도한 제목(검수/하자/지재권…)을 가리킴, 결제 분기 문장, 별첨 프리셋 canonical.
- 저장: contract options.template + design_rounds·monthly_fee·included_hours·original_contract·original_date(zod 허용목록에 추가, **마이그레이션 없음** — options 는 jsonb). options 는 canonicalContent 에 들어가서 새 계약서 해시만 달라지고 옛 문서 해시는 그대로. options.template 없는 옛 계약서 = sw → 종이 제목 "외주 개발 계약서"·머리 문장 그대로(contractPaperText). 다른 템플릿은 종이 제목도 바뀜(웹사이트·앱 제작 / 유지보수·운영 / 기능 추가(변경) 계약서).
- 관리자: 계약 조항 카드 "템플릿" select → "n개조 · 설명" 미리보기 → "이 템플릿 넣기"(confirm 후 본문 교체), 같은 템플릿이면 버튼 이름이 "템플릿 다시 넣기"(e2e11 이 이 이름으로 누름). 템플릿별 입력칸만 보임(유지보수엔 선금·하자보수 칸 숨김, 값은 유지 — 프로젝트 허브 결제 행이 options.deposit_percent 를 읽음). 원계약 칸은 서명된 계약서 datalist, 고르면 체결일 자동. contractFromQuote = sw + 디자인 수정 2회.
- 함정: 유지보수 계약서도 개요표 "계약 금액"은 품목 합계(견적에서 온 금액). 월 유지보수료 칸이 비면 본문도 그 합계를 월 금액으로 씀 → 품목에 월 금액을 둘지 연간 금액을 둘지 오너 확인 필요.
- 별첨 프리셋(options.ts ANNEX_TEXT_PRESETS): 과업 범위서 + 요구사항 정의서(기능 목록 표·우선순위) + 일정표(단계·기간·산출물·갑 확인) + 검수 체크리스트(결함 등급·결과 표) + 계정·자료 인도 목록(비밀번호는 적지 말라는 문장 포함).
- 확인 도구 C:\Temp\pluck-docs6: e2e12.mjs(픽스처 94개: 4종 넣기·입력칸·저장·종이 제목, 툴바 전 기능, 찾기·바꾸기, 조 번호 정리, 전체 화면, 저장·새로고침 무손실, Word/구글 붙여넣기, 360/390 넘침 0 + 툴바 내부 스크롤, 발송·공개 렌더, 서버/인쇄 PDF, 공개 문구 수정 다이얼로그 에디터·전체 화면·Esc), out/ 스크린샷·PDF(page*.png = PDF 페이지 렌더). e2e10·e2e11 재실행 통과 — 서버는 CRM_FIXTURE=1 PROJECT_VAULT_KEY=(C:\Temp\pluck-docs4\testkey.txt) 로 띄워야 e2e10 이 돎.

## 별첨 annexes (2026-11-30, 오너: "별첨 추가처럼 페이지 추가")
- documents.annexes jsonb 배열(계약서만) {id,title,kind:'text'|'quote',body,quote}. 인쇄 시 별첨마다 break-before:page + "별첨 n. 제목"(n = 배열 순서, 저장 안 함). 본문 참조는 텍스트("별첨 1에 따른다"); 본문에 별첨 개수보다 큰 번호가 있으면 편집기가 경고(annexMentions).
- '견적서 첨부'(kind quote): 브라우저는 출처(quote_id, option_id)만 보내고 **서버가 매 저장마다 스냅샷 재생성 + 발송 update 에서 마지막 갱신 → 이후 트리거로 동결**. quote_id null = 그 계약서 자신의 품목. 출처 견적이 지워지면 마지막 스냅샷 유지.
- **annexes 가 비면 예전처럼 "별첨. 견적 내역"(items 표) 한 장** → 0006 이전 계약서 출력 불변. 계약서 만들기는 이제 별첨 1 = 견적서 를 기본으로 넣음.
- 이미지 별첨은 안 만듦(비공개 Storage, PNG/JPG 2MB 는 다음 과제).

## 복사 작성 duplicateDocument
- 같은 kind 새 draft: 고객·받는 곳·품목/안·결제 조건·본문·별첨(새 id) 복사, 번호 새로(트리거), issue_date 오늘, 견적 유효기간 재계산. 서명·토큰·발송/열람/서명 필드·스냅샷·해시·selected_option 은 복사 안 함. 목록 행 "복사" + 문서 화면 "복사해서 새로 작성" → 바로 그 편집기로 이동.

## 안별 견적 quote_options / selected_option (2026-11-30, 오너: "견적서는 안별로 달라서")
- **기존 `options` 컬럼은 결제 플랜용이라 이름 충돌 → 안 목록은 quote_options.** 2개 이상일 때만 "안별"; null/1개 = 레거시 컬럼(items/subtotal/vat/total/payment_terms)이 유일한 안 → 화면·PDF 가 0006 이전과 동일(A안 라벨 없음). 백필 = 아무것도 안 바꿈(기존 행 quote_options NULL).
- 안별 저장 시 레거시 컬럼 = 첫 안 미러. 목록 합계(listTotalLabel) = 승인안 합계, 미승인 "385만~572만", 정렬은 승인안/최소값.
- 500만원 결제 규칙은 **안마다 그 안의 공급가로** (priceOption, 서버 재계산).
- 승인: 안 2개 이상이면 서명 액션에 optionId 필수 → selected_option{id,name,subtotal,vat,total} 을 sign update 에 같이 저장. expectedHash 는 선택 전 내용으로 비교, content_hash·서명 행 해시·snapshot 은 **선택 포함**으로 계산.
- 0006 트리거: annexes·quote_options = 내용 컬럼(발송 후 동결). selected_option 은 "sent/viewed → signed 로 바뀌는 그 update 에서 1회"만, 이후 동결.
- 해시 호환: canonicalContent 는 annexes(비어 있지 않을 때)·quote_options(2개+)·selected_option(있을 때)만 추가 → 0006 이전 문서 해시 불변.
- 계약서 만들기: 승인안 사용, 미승인이면 관리자가 안을 고름(adm-doc-pick). 선금 = 그 안 deposit_percent → 문구 → 그 안 공급가 규칙. contract.options.quote_option = {id,name}. Discord: 승인 시 "선택안", 열람 시 안별 합계.

## 0006 프로덕션 적용 (2026-11-30)
- Oinzi 프로필 PLUCK 로 SQL Editor 에서 실행(생성기 C:\Temp\pluck-docs2\oinzi\make.py → node D:\auto-browser\native\agent.mjs <script>). Q-2026-0001 md5(to_jsonb - 새 컬럼) 적용 전후 동일(468993f2…), annexes [] / quote_options·selected_option NULL, 제약 3개·가드 함수 갱신 확인.
- SQL Editor 자동화 함정: Run 버튼 = `button[data-testid=sql-run-button]`. task.js 로 넘기는 템플릿 리터럴 안 정규식의 `\s`·`\b` 는 백슬래시가 먹혀 실패 → 셀렉터·startsWith 사용. `drop trigger` 가 있으면 "Run query" 확인 다이얼로그. 결과 패널 innerText 는 넓은 표의 오른쪽 열이 잘림 → 확인 쿼리는 열을 적게.
- 로컬: PG17 클러스터 C:\Temp\pluck-docs\pg 를 포트 55432 로 띄워 stub+0001~0006(0006 두 번) + 트리거 테스트 C:\Temp\pluck-docs2\t6.sql·t6b.sql.

## 계약서 문구 수정 제안 → 상대 확인 (0007, 2026-11-30, 오너: "서명 전까지 서로 문구 수정, 확인 버튼, 이력 남게")
- 범위: **계약서 본문(documents.body)만**, sent/viewed 동안만. 금액·품목·별첨은 여전히 '새 버전 만들기'. 모델 = 제안 → 상대가 동의(반영)/다시 제안/거절, 작성자는 취소. 문서당 pending 1개(partial unique index). pending 이 있으면 서명 불가(화면 + signDocument + DB 트리거 3중).
- document_revisions = append-only 이력(seq 트리거 부여, body_before/after 전문 저장, status pending→accepted|rejected|withdrawn|superseded 한 번만). insert 트리거가 body_before = 현재 body 를 강제 → 낡은 화면에서 낸 제안은 DB 에서 거절. 상대 제안에 "다시 제안" = 기존 것 superseded(내 것이면 withdrawn) 후 새 insert(두 단계, 실패 시 재시도면 됨).
- **본문 반영은 RPC document_revision_accept 만**(security invoker, 한 트랜잭션: 제안 accepted → body + body_revision+1 → 공급자 도장 행 추가). documents 가드는 보낸 계약서의 body 변경을 "body_revision+1 이고, 같은 트랜잭션(decided_at = now())에 accepted 된 제안의 before/after 와 일치"할 때만 허용 → REST 로 본문 직접 수정 불가. draft 에서 body_revision 변경 금지.
- 공급자 도장: 0005 의 unique(document_id, role) 를 지우고 client 만 partial unique. 반영마다 같은 도장 파일로 provider 행을 새 해시로 추가(user_agent 'admin:revision:n' 표시, 관리자 서명 기록에 "수정 n번 반영 문구에 도장"). paperSignatures/latestPerRole 이 역할별 **최신 행**만 종이에 씀.
- 해시: body_revision 은 canonicalContent 에 안 넣음(기존 해시 불변). 서명 시 expectedHash 가 현재 본문을 그대로 검증. 관리자 제안은 해시 대신 bodyRevision 을 같이 보내 낡은 화면 방지.
- 이벤트 kind 'revision'(detail {action, seq, by}) — 0007 이 kind check 를 document_events_kind_check_v2 로 교체. 공개 레이트 리밋 revision 30/시간. Discord 는 고객 행동만(요청/동의/거절/취소).
- 0007 적용 전 배포돼도 안전: repo.revisions() 는 테이블이 없으면 [] (기능만 숨음), 제안 시 "0007 적용" 안내. body_revision 없으면 0 으로 읽음.
- 화면: 공개 페이지 "문구 수정 요청"(Tiptap RichEditor 를 다이얼로그에서 재사용, 관리자 밖에서도 됨), pending 카드(diff + 버튼), "수정 이력 n건" 타임라인(details 펼치면 diff). 전부 doc-screen-only + revisions.css print 숨김 → PDF/인쇄엔 합의된 본문만. 관리자 = 문서 화면 RevisionsCard(수락(반영)/고쳐서 다시 제안/거절, 내 제안 고치기/취소). 무효·새 버전 만들 때 pending 은 자동 정리(closePendingRevision).
- diff = lib/documents/diff.ts 순수 함수(LCS 줄 단위 + 바뀐 줄 안 단어 단위, 빈 줄·표 구분선 무시, 서식만 바뀐 줄 표시, 바뀐 곳 주변 + 그 조항 제목만 보여주고 나머지 "같은 줄 n개"). 패키지 추가 없음.
- 함정: 반영 직후 문서 updated_at 이 바뀌어 관리자 Editor 가 key 로 다시 마운트됨(정상). 고객 제안은 문서 updated_at 을 안 바꿔서 관리자 detail 쿼리는 포커스/60초 뒤 갱신. 하이드레이션 전 클릭은 무시됨(e2e 는 재클릭).
- 확인: C:\Temp\pluck-docs3 — t7.sql(트리거·RLS 55개, setup.sh <db> 7 로 0001~0007·0007 두 번), t7b.sql(기존 행 md5 적용 전후 동일), diff-test.mts(jiti), e2e7.mjs(51개, 픽스처, 모바일 390 포함), out/ 스크린샷·PDF. 프로덕션 0007 은 `drop trigger`/`drop constraint` 가 있어 SQL Editor 확인 다이얼로그가 뜬다.

## PDF·인쇄 (함정 많음)
- 0006: 별첨 `.doc-annex-page`·`.doc-page-break` 는 break-before:page(화면에선 점선 + "페이지 나눔"), 본문 표 `.doc-rtable` 은 break-inside:avoid. 페이지 나눔은 DocumentBody 를 여러 .doc-body 로 쪼개 그 사이 블록 div 에 건다(grid 안 강제 나눔에 기대지 않음).
- 서버 PDF = 같은 /d/[token] 페이지를 headless Chromium 이 인쇄. Vercel: @sparticuz/chromium + puppeteer-core(serverExternalPackages, outputFileTracingIncludes 로 bin/*.br 포함, maxDuration 60). 로컬: CHROME_PATH → %LOCALAPPDATA%/ms-playwright/chromium-*/chrome-win64. 브라우저(쿠키 없음)가 draft 도 열 수 있게 ?render=<2분 HMAC 티켓>(DOCUMENT_RENDER_SECRET, 없으면 service key 파생). 티켓 렌더는 열람 집계 안 함.
- 머리글/쪽번호는 CSS @page 마진 박스(Chrome 131+): 공통 폰트는 document.css, content 는 paper.tsx 가 문서번호로 인라인 <style>. Ctrl+P 와 서버 PDF 를 픽셀 비교하면 차이 0 (2026-11-30). 사파리는 n / N 이 안 나올 수 있음.
- 폰트: 문서 전용 "Paperlogy Doc" = 공식 TTF v1.001 전체(한글 11,172자) 를 woff2 로, 한자는 -hanja 파일로 분리(unicode-range). 재생성 scripts/subset-doc-font.py <TTF 폴더>(원본 C:\Temp\lp-hero\font\src\z). LP 용 core/ext 서브셋과 섞지 말 것.
- **Tailwind preflight img{max-width:100%}** 가 absolute 도장 이미지를 (인) 글자 폭으로 줄였음 → .doc-seal-img/.doc-sig-seal max-width:none. `.doc-paper h1{margin:0}` 리셋이 .doc-title 여백을 이겨서 `.doc-paper .doc-title` 로 씀.
- 합계표 고아 페이지 방지: .doc-items break-after:avoid + .doc-totals break-before:avoid (마지막 행을 끌고 감). 행·서명 칸·합계는 break-inside:avoid, thead 는 페이지마다 반복.
- Turbopack: pdf.ts/repo.ts 의 동적 fs/path 호출에 /*turbopackIgnore: true*/ 가 없으면 "whole project traced" 경고 + 함수 번들 비대.

## 확인 도구 (레포 밖 C:\Temp\pluck-docs)
- 0006 e2e = C:\Temp\pluck-docs2\e2e6.mjs (57개 검사, 픽스처 파일 삭제 후 시작): 단일 견적 → 계약서(툴바로 제목·굵게·목록·표·페이지 나눔) + 별첨 프리셋/순서/삭제 → 발송·게이트·서명·PDF → 서명된 계약서 복사 → 2안 견적·모바일 B안 승인 → 승인안 계약서 → 미승인 복사본에서 안 고르기 → 0006 이전 모양 행 주입. PDF 확인 render.py(PyMuPDF 콘택트 시트 + 페이지별 첫 줄). 모바일 dialog 제출 버튼은 tap() 이 안 먹어 click().
- `CRM_FIXTURE=1 next dev -p 3100` 이면 문서 저장소가 OS temp 의 pluck-documents-fixture.json(서명 이미지 포함)로 바뀌어 DB 없이 전체 흐름이 돈다. e2e.mjs = 설정 도장 그리기 → 14품목 견적 → 발송 → 계약서 만들기(옵션 반영 확인) → 발송 → 모바일 390 터치(CDP touch) 승인 → 데스크톱 마우스 서명 → 서버 PDF + emulateMedia print PDF. PDF 는 PyMuPDF(pymupdf)로 PNG 렌더해 눈으로 확인(pdftoppm 없음).
- 로컬 PG17(C:\Program Files\PostgreSQL\17) 에 stub(auth.jwt, storage, extensions.pgcrypto) 깔고 0001~0005 를 두 번 돌려 idempotent·트리거·RLS 를 검사했다(C:\Temp\pluck-docs\stub.sql, t.sql).
- e2e-gate.mjs(같은 폴더) = 결제 조건 자동/선택 → 발송 다이얼로그 비밀번호·복사 → 100% 계약서 조항 → 게이트 HTML 누출 검사 → 오답·레이트 리밋 → 쿠키 속성·새로고침 → /pdf 쿠키/위조/티켓. Next 16 은 레포당 dev 서버 1개만 허용(두 번째는 'Another next dev server is already running' 으로 종료). 클립보드는 Windows 에서 
 으로 읽힘, context.cookies(url) 은 path 가 맞는 URL 을 줘야 path 스코프 쿠키가 보임.

## 입금 계좌 + 사업자등록증·통장 사본 (0011, 2026-12-01, 오너: "계약서에는 돈 어디로 받을지도… 상대방이 열면 사업자등록증과 통장 사본을 다운받기")
- document_settings.bank_name/bank_account/bank_holder(''=미설정) + business_cert_path/bankbook_path(document-files 버킷 provider/<kind>-<ts>.<pdf|png|jpg>, DB check 가 경로 모양 강제). 0011 은 버킷을 PNG 1MB → PNG/JPEG/PDF 5MB 로 넓힘(drop 없음, update storage.buckets 만).
- **계좌는 스냅샷, 파일은 스냅샷 아님**(의도): 계좌는 providerFromSettings → 발송 때 documents.provider 에 들어가 보낸 문서는 보낸 계좌 그대로. 빈 값은 스냅샷에 아예 안 넣음 + canonicalContent 도 값 있을 때만 → 0011 이전 문서 해시·출력 불변(옛 스냅샷엔 '입금 계좌' 줄 없음). 파일은 /d/<token>/files/<kind> 가 **항상 지금 설정 파일**을 줌(통장 바꾸면 옛 링크도 새 파일). 지우면 버튼·라우트(404) 바로 사라짐. Storage 옛 파일은 안 지움.
- 출력: bankAccountText(format.ts) "OO은행 123-456-789, 예금주 X"(은행+번호 둘 다 있어야 표시). 견적서 = 공급자 표 마지막 줄, 계약서 = 개요표 계약 금액 아래. 계약서 제6조는 **새로 만들 때/템플릿 다시 넣기 때만** 계좌 문장(이미 만든 본문은 안 바뀜) — 템플릿은 줄바꿈만 지우고 이스케이프는 serializeRich 가 함(2026-12-01 부터 템플릿을 블록으로 만들어 직렬화 → 폼 값의 * \ _ = 도 자동 안전. 옛 테스트 C:\Temp\pluck-docs5\bank-test.mts 는 옛 목록 모양이라 C:\Temp\pluck-docs6\bank-test12.mts 로 갱신, 32개).
- 다운로드 라우트 규칙 = /pdf 와 같음: TOKEN 정규식, draft 404, 게이트 쿠키 없으면 303 /d/<token>(쿠키 path=/d/<token> 라서 /files 도 포함). **무효 문서도 허용**(계좌·등록증은 문서와 무관, 무효 안내는 이미 화면에 있음). 레이트 리밋·기록 = 'view' kind + detail.file(새 kind 없음 → 0007 kind_check_v2 그대로), 관리자 기록엔 "통장 사본 받음". Discord 없음. 응답: content-type 은 경로 확장자, Content-Disposition attachment + filename*=UTF-8''플럭_사업자등록증.pdf(ASCII 폴백 pluck-business-registration.pdf), private no-store, noindex, nosniff.
- 업로드 = 서버 액션 saveProviderFile(FormData, getAdmin 재검사), 형식은 이름·mime 이 아니라 **매직 바이트**(%PDF- / PNG+IHDR / FFD8FF). **한도 4MB**(오너 요청은 5MB 였지만 Vercel 함수 요청 본문 상한 4.5MB) → next.config experimental.serverActions.bodySizeLimit "4.5mb"(기본 1MB, 모든 액션에 적용됨). 관리자 미리보기·문서 화면 버튼 = /api/documents/provider-files/<kind>(?inline), 기록 안 함.
- 0011 미적용 상태에서 배포되면: 설정 읽기는 normalizeSettings 로 빈 값(화면 정상), 설정 저장·파일 올리기는 "0011 을 먼저 적용" 안내로 실패. 버킷 mime 제한 때문에 0011 전엔 PDF/JPG 업로드가 Storage 에서 거부됨.
- 확인: C:\Temp\pluck-docs5 — setup.sh <db>(0001~0010 + 0011 두 번), t11.sql(길이·경로 check), e2e11.mjs(픽스처 62개: 가짜 PDF 거부, 확장자 속인 PNG 는 png 로 저장, 계좌 전/후 스냅샷, 제6조 문장, 템플릿 다시 넣기 왕복, 게이트 303·다른 문서 쿠키 303, 다운로드 헤더·바이트, 인쇄/서버 PDF 에 계좌 있고 버튼 없음, 360/390 넘침 0, 무효 후 다운로드, 파일 삭제 후 404), out/ 스크린샷·PDF. 개인사업자 사업자등록증(명)에 주민번호가 보이면 뒷자리 가린 파일을 올리라고 설정 화면에 적어 둠.

## 견적서 기본양식 보강: 업태·종목, 예상 기간, 기본 견적 조건 (0013, 2026-12-02, 오너: "견적서 기본양식에서 빠진 게 있는지 봐줘")
- 업태·종목 = document_settings.business_type/business_item(''=미설정, 60/100자 check). 계좌(0011)와 **같은 규칙**: providerFromSettings·관리자 providerFrom 이 값 있을 때만 스냅샷에 넣고, canonicalContent 도 값 있을 때만 → 0013 이전 문서 해시·출력 불변(공급자 표 6줄 그대로). 견적서 공급자 표에서 **주소 다음**(표준 견적서 순서), 비면 줄 없음. 계약서 을 서명 블록엔 안 넣음(오너 결정).
- 예상 기간 = 견적 options.duration(jsonb, 마이그레이션 없음, 60자). saveDraft 가 quote options 를 통째로 다시 만들기 때문에 duration 을 거기서 따로 살려야 함(빠뜨리면 저장 시 사라짐). 빈 값은 저장 안 함. 종이 QuoteTop dl 의 "예상 기간" 줄. **안별**: QuoteOption.duration(안 편집 카드 "이 안의 예상 기간", priceOption 이 값 있을 때만 저장, canonicalContent quote_options 에 `duration || undefined`) → OptionBlock 요약 아래 "예상 기간: …". 견적서 전체 값은 그대로 QuoteTop 에 나옴(안별 값이 덮어쓰지 않음, 비교표 열은 안 만듦). 계약서 만들기로는 안 넘어감(계약서는 계약 기간 칸이 따로 있음).
- 기본 견적 조건 = document_settings.quote_terms(3000자, DB default = format.ts DEFAULT_QUOTE_TERMS 와 **글자까지 같아야 함** — test/quote-terms.test.mjs 가 마이그레이션 리터럴과 비교). **새 견적서 newForm 에서만** 비고(notes)에 채움 → 기존·복사·새 버전 견적은 안 바뀜. 하자보수 줄은 토큰 `{하자보수 기간}` 을 quoteTermsText 가 설정 warranty_months 로 "N개월" 치환, 0개월이면 그 줄 삭제(하드코딩 3 금지가 오너 요구). 설정에서 비우면 새 견적 비고도 빈칸. 종이 제목은 계속 "비고"(옛 견적 출력 불변 때문에 이름 안 바꿈). 비고 칸 rows 8.
- 0013 미적용 배포: 설정 읽기는 normalizeSettings 로 빈 업태·종목 + 기본 조건(화면 정상, 새 견적 비고도 채워짐), 설정 저장만 "0013 을 먼저 적용" 안내로 실패. 0013 은 add column/check 만이라 SQL Editor 확인 다이얼로그 없음(주석에도 drop 이라는 단어를 안 씀 — 키워드 검사 대비).
- 빠진 것 검토 결과(구현 안 함): 공급자 담당자 칸(1인 사업자라 대표=담당, 연락처·이메일이 이미 있음), 품목별 세액 열(합계표에 부가세 있음), 할인 줄, 납품 장소(SW 라 해당 없음).
- 함정: 비고 textarea 의 접근성 이름에 textarea 값이 섞여 getByLabel("비고", {exact:true}) 가 안 잡힘 → e2e 는 xpath `//label[normalize-space(text()[1])='비고']/textarea`. 설정 화면이 길어져 e2e11 의 도장 그리기(뷰포트 밖 좌표)가 실패 → 그리기 전에 scrollIntoViewIfNeeded 한 사본 C:\Temp\pluck-docs5\e2e11b.mjs 를 쓴다. 8줄 조건이 붙으면 1품목 견적도 비고가 2쪽으로 넘어감(.doc-term break-inside:avoid, 의도된 동작).
- 확인: C:\Temp\pluck-docs8 — setup.sh <db>(0001~0012 + 0013 두 번), t13.sql(기존 행 보존·기본 조건 8줄·check 3개·NULL 거부), e2e13.mjs(픽스처 47개: 설정 저장·61자 거부, 새 견적 비고 6개월 치환, 기존 draft 비고 불변, 예상 기간 저장·복원, 발송 스냅샷, 발송 후 설정 바꿔도 공개·PDF 는 스냅샷, 서버/인쇄 PDF 텍스트, 옛 견적 6줄, 안별 기간, 360/390 넘침 0), out/server-quote-p1.png·p2.png.

## 문서 링크 미리보기(카톡·SNS) — 2026-11-30
- /d/[token] 의 generateMetadata 가 종류(견적서/계약서)만 드러내는 OG 카드를 준다(public/og/{quote,contract,document}.png, 1200x630). 제목·고객·번호·금액은 게이트 뒤라 미리보기에 절대 넣지 않는다. draft·없는 토큰은 중립 "문서" 카드.
- 카카오톡은 URL별로 미리보기를 캐시 → 이미 공유한 링크는 예전 카드가 남는다(카카오 공유 디버거에서 초기화 가능).
- 카드 이미지는 Paperlogy로 HTML 렌더 후 스크린샷(C:\Temp\og.cjs). 문구 바꾸면 다시 렌더.

# 프로젝트 허브(0010): 계약서 서명 → 프로젝트 자동 생성, 계정 보관함(AES-GCM, PROJECT_VAULT_KEY), 링크·갱신·작업 기록, 하자보수 기간 계산

## 구조와 WHY (2026-12-01, 오너: "계약서가 승인되면 프로젝트관리에서 프로젝트 관리까지… 아이디·비밀번호 다 보관해서 프로젝트별로")
- 서명 → 프로젝트 = lib/projects/contract.ts syncProjectFromContract. 호출처 2곳: app/d/[token]/actions.ts signDocument(서명 저장 **후**, service role, 실패해도 서명은 성공 — catch 후 로그만) + 관리자 계약서 화면 "프로젝트 만들기/열기"(projects-actions.ts projectFromContract, 이미 서명된 옛 계약서 백필용). DB 함수가 아니라 TS 인 이유: 픽스처 저장소에서도 같은 코드가 돌아야 해서(문서 모듈과 같은 판단).
- 멱등성: projects.contract_id **unique index** + project_payments.schedule_key("<계약서id>:deposit|balance") unique. 계약 내용(기간·금액·하자보수·상태·결제 행)은 "이 계약서가 이 프로젝트를 처음 만날 때"(project.contract_id !== doc.id)만 반영 → 이후 버튼은 그냥 열기(오너 수정값 안 덮음). 새 버전 계약서 재서명은 옛 계약서의 **미입금** 행을 넘겨받고, 이미 입금된 종류는 다시 안 만듦.
- 프로젝트 찾는 순서: contract_id = 이 계약서 → documents.project_id(수동 연결) → 이전 버전(supersedes_id)의 project → 원본 견적서의 project → 없으면 새로(고객은 doc.client_id → 견적 client_id → 이메일(소문자) 일치 → 새 고객). 계약서·견적서의 project_id/client_id 도 채움(0005 가드는 서명 후에도 이 두 칸 변경 허용).
- 상태 규칙: 기획/계약일 때만 바꿈. 시작일이 미래면 'contract'(착수 전), 아니면 'in_progress'. 진행/검수/완료 등은 그대로.
- 결제: 선금 = round(total(VAT 포함) × deposit_percent), 기한 서명일(KST)+7, note "선금 N% · 계약일로부터 7일 이내". 잔금 = 나머지, 기한 term_end(없으면 null), note "검수 완료 후 7일". 100% 면 선금만, 0% 면 잔금만. deposit_percent 출처 = options.deposit_percent → 결제 문구 → 500만원 규칙. **'선금' 라벨은 0010 이 label check 에 추가**(그래서 drop constraint 있음).
- 하자보수 종료일 = lib/projects/dates.ts periodEnd(검수 완료일 없으면 마감일, N개월) — 민법 160조식(해당일 전날, 해당일 없는 달은 말일: 11-30+3개월 → 02-28). 오버뷰에서 마감일 바꾸면 warranty_until 도 다시 계산.
- 계정 보관함: secret 만 앱에서 AES-256-GCM(lib/projects/vault-crypto.ts, iv 12B 매번 새로, AAD = project_id+credential_id → 다른 행에 붙인 암호문은 안 열림). DB check 가 base64/iv/tag 모양을 강제해서 평문 저장 불가(NULL 부분 통과 방지로 coalesce — 처음엔 NULL 이 check 를 통과했음). login_id·url·notes 는 **평문**(목록·검색용, UI 에 "메모는 암호화 안 돼요" 표시). 목록 쿼리는 CREDENTIAL_LIST_COLUMNS 만 select → 암호문도 브라우저로 안 감. 복호화는 revealCredential 한 곳(getAdmin 재검사 → 복호화 → 감사 행 insert 성공해야 값 반환). 화면은 20초 뒤/탭 숨김 시 state 에서 지움. 키 없으면 저장·보기 전부 거부(평문 폴백 없음), 목록 이름은 보임.
- project_credential_events = append-only(트리거가 update/delete 거부, authenticated 는 select/insert 만). FK 없음 → 계정·프로젝트 지워도 기록 남음. detail 엔 label/service/changed 만, 값 절대 X.
- 허브 탭(?tab=, replaceState): 개요·일정(project_tasks 재사용)·결제(project_payments)·계정·링크·인프라·갱신·하자보수·기록. tasks/payments/projects 칸(인프라·유지보수 메모, 하자보수)은 기존처럼 브라우저 직접 쓰기(useCrm) → **픽스처 모드에선 저장 불가(기존 동작)**. links/renewals/notes/credentials 는 서버 액션(픽스처에서도 동작). 목록 알림: 미입금 지남·만료·갱신 D-30·하자보수 D-30(WARN_DAYS).

## 함정
- 픽스처: lib/projects/store.ts 가 OS temp 의 pluck-projects-fixture.json(lib/crm/fixture.ts 로 시드)을 쓰고, 픽스처 모드 layout 은 clients/projects/tasks/payments/activity 를 **이 파일에서** 읽는다. 데모 데이터가 이상하면 이 파일 삭제.
- Next 서버 액션은 클라이언트당 **직렬** 실행 → 프로젝트 상세는 loadDocuments·loadProjectHub·loadRenewals 가 줄 서서 옴(e2e 는 텍스트 대기 필요).
- PROJECT_VAULT_KEY 를 바꾸거나 잃으면 기존 비밀번호 전부 못 엶(키 순환 미구현, key_version=1 만 저장). 값은 비밀번호 관리자에도 보관.
- 0010 적용 전 배포되면: 허브 탭은 "0010 적용" 안내, 서명 시 프로젝트 생성은 로그만 남기고 실패(서명은 정상) → 적용 후 계약서의 "프로젝트 만들기"로 복구.
- 확인 도구: C:\Temp\pluck-docs4 — setup.sh <db>(stub+0001~0009, 0010 두 번), t10.sql(28개: label/unique/평문 거부/append-only/RLS), e2e10.mjs(픽스처 80개 + PHASE=nokey 9개), out/ 스크린샷. `npm test` = test/project-hub.test.mjs(암호 왕복·변조·기간 계산).

# Admin 디자인 시스템: 토큰·프리미티브·상태색 단일 출처 (2026-12-01)

## WHY (오너: "관리자가 체계가 안 잡혀 있어, 디자인이")
- 화면마다 제목·버튼 크기·카드 여백·탭·배지 색이 제각각이었다. 정체성(어두운 사이드바, paper/sage 배경, 라임 포인트)은 유지하고 **규칙만** 통일했다. 감사·전후 캡처: C:\Temp\admin-design (audit.md, before/after, sheets/ 전후 비교).

## 규칙 (새 화면 만들 때)
- 값은 admin.css 맨 위 토큰만 쓴다: 간격 --adm-s-*, 글자 --adm-fs-page/section/sub/body/meta/micro/kpi, 반경 --adm-r-*, 표면·글자·테두리 --adm-surface*/--adm-muted/--adm-border*, 상태색 --adm-<tone>-bg/fg. 임의 px·색 하드코딩 금지.
- 상태 색은 `_app/status.ts` 의 tone 매핑이 유일한 출처(문의·프로젝트·리드·문서). 배지 `.adm-badge.is-<tone>`, 상태 select `.adm-status-select.is-<tone>`. 새 상태를 추가하면 여기 tone 부터.
- 페이지 머리말·섹션 카드·버튼·입력·탭·배지·빈 상태·KPI 는 ui.tsx 공용 조각/클래스로. 화면별 one-off 스타일을 새로 만들지 않는다.
- 모바일(≤640): 표는 카드형으로 바뀐다(thead 는 정렬 pill). 360/390 에서 가로 넘침 0 을 Playwright 로 확인(C:\Temp\pluck-docs4\e2e10.mjs 가 9화면 검사).
- 문서 종이(components/documents/document.css, paper)는 인쇄 전용이라 이 시스템과 분리 — 건드리지 않는다.

# 견적·계약 삭제·숨기기 (0012, 2026-12-02, 오너: "견적·계약에 삭제 기능이 없네")

## 규칙과 WHY
- 서명 안 된 문서(작성 중·발송·열람·무효)는 목록·편집 화면 어디서든 삭제(deleteDocument). 보낸 문서를 지우면 고객 링크는 "찾을 수 없어요"가 된다 → 확인창에 그 말을 쓴다.
- 서명된 문서는 증거라 삭제 불가(0005 documents_guard_delete 그대로) → archived_at 으로 "목록에서 숨기기", 목록의 '숨긴 문서' 탭에서 다시 보이기. archived_at 은 내용 컬럼이 아니라 서명 후에도 바뀐다.
- 0012 가 document_signatures·document_revisions 의 FK 를 cascade 로 바꿨다: 발송 때 복사된 공급자 도장 행 때문에 보낸 문서가 restrict 로 안 지워졌었음. 서명 문서는 부모 삭제 자체가 막히니 서명 기록이 날아갈 일 없음. revisions_guard_delete 는 부모가 이미 없을 때(cascade)만 통과, 직접 삭제는 여전히 거부.
- 함정: 발송 때 Storage 에 복사된 도장 PNG(signatures/<id>/provider-*.png)는 지우지 않는다(공급자 도장 사본뿐, 고객 정보 없음).
- 확인 스크립트 C:\Temp\pluck-docs7\del.cjs (픽스처, 11개 검사), 로컬 PG 검사 /tmp/t12.sql 패턴(pluck-docs5/setup.sh 뒤 0012 두 번).
