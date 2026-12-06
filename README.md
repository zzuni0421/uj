# 우주닝 · R2 무료 사용량 기반 스타터

## 구성
- GitHub Pages: 프론트엔드
- Supabase: Auth 및 영상 메타데이터
- Cloudflare R2: 비공개 영상 저장
- Cloudflare Worker: 관리자 검증, R2 임시 업로드/재생 URL 발급

## 무료 사용량 관련 주의
R2 Standard 무료 사용량은 월 10GB-month 저장, Class A 100만 요청, Class B 1,000만 요청이며 인터넷 전송료는 무료입니다. 무료 한도를 넘으면 비용이 발생할 수 있습니다. 이 프로젝트는 영상 저장 총량을 9.5GB로 제한하고 영상 1개당 1GB 제한을 둡니다. 무료 사용량이 영구 무제한이라는 뜻은 아닙니다.
Workers Free는 하루 100,000 요청입니다. Supabase 무료 플랜도 별도 제한이 있습니다. 배포 후 Cloudflare/Supabase 대시보드에서 사용량과 결제 설정을 확인하세요.

## 1. Supabase
1. 새 프로젝트 생성
2. SQL Editor에서 `supabase/schema.sql` 전체 실행
3. Authentication > Providers에서 Email을 켜고 이메일 인증 설정 확인
4. 가입 후 Authentication > Users에서 본인 계정 UUID를 확인
5. SQL Editor에서 `update public.profiles set role='admin' where id='UUID';` 실행
6. Project Settings > API에서 Project URL과 publishable/anon key 확인
7. `config.example.js`를 `config.js`로 복사하고 값 입력. `config.js`는 저장소에 커밋해도 되는 공개 설정만 포함. service role 키 절대 금지.

## 2. Cloudflare R2
1. R2에서 `ujuning-videos`라는 Standard bucket 생성
2. R2 API token을 만들고 해당 bucket에만 Object Read & Write 권한 부여
3. Account ID, Access Key ID, Secret Access Key를 준비
4. 이 버킷은 Public Access를 활성화하지 마세요.
5. CORS 정책에 사이트 도메인 허용. 예시:
```json
[
  {
    "AllowedOrigins": ["https://YOUR-GITHUB-USERNAME.github.io"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag", "Content-Length", "Content-Type", "Accept-Ranges", "Content-Range"],
    "MaxAgeSeconds": 3600
  }
]
```

## 3. Worker 배포
1. Node.js 설치 후 `worker` 폴더에서 `npm install`
2. `wrangler.toml`의 ALLOWED_ORIGIN, SUPABASE_URL 수정
3. `wrangler.toml`의 R2 bucket 이름이 실제 bucket과 같은지 확인
4. `npx wrangler login`
5. `npx wrangler deploy`
6. Worker Secrets 설정:
```bash
npx wrangler secret put ACCOUNT_ID
npx wrangler secret put R2_BUCKET
npx wrangler secret put R2_ACCESS_KEY_ID
npx wrangler secret put R2_SECRET_ACCESS_KEY
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
```
`R2_BUCKET` 값은 `ujuning-videos`. Supabase service role key는 Worker secret에만 저장하고 프론트엔드에 절대 넣지 마세요.
7. Worker URL을 `config.js`의 WORKER_URL에 입력.

## 4. GitHub Pages
저장소 루트에 `index.html`, `styles.css`, `app.js`, `config.js`를 올리고 Settings > Pages에서 배포.
`worker/`와 `supabase/` 폴더는 저장소에 함께 보관해도 됩니다.

## 현재 제한 및 중요한 기술 메모
- 영상 1개 최대 1GB, 누적 예약+등록 용량 9.5GB로 제한.
- 업로드는 브라우저에서 R2로 직접 PUT하므로 Worker 본문 크기 제한을 통과하지 않습니다.
- 재생은 15분 만료 GET 서명 URL이며 HTML video의 Range 요청을 R2가 처리합니다.
- 이 구현은 MP4/H.264/AAC를 권장합니다. MOV/WebM은 브라우저 호환성이 다를 수 있습니다.
- 9.5GB는 안전 여유를 둔 앱 내부 제한이며, 다른 앱/버킷이 같은 계정 무료 사용량을 소비하면 실제 무료 한도는 더 낮아집니다.
- R2 presigned URL은 만료 전에는 URL을 가진 사람에게 접근 권한을 주는 bearer token입니다. 절대 공개 게시판에 URL을 올리지 마세요.
- 업로드 도중 브라우저를 닫으면 만료 전까지 예약 공간이 잠시 점유될 수 있습니다.
- 운영 전에는 실제 계정에서 가입/관리자 승격/업로드/재생/탐색/삭제를 테스트하세요. 모든 계정 설정과 무료 한도는 제공업체 정책 변경의 영향을 받습니다.
