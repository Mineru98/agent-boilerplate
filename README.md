# Multi-tenant MCP Mini ERP Boilerplate

멀티 테넌트 미니 ERP, 권한 기반 동적 MCP 툴 노출, OpenGateway LLM 어댑터, 스크립트 임베드형 FAB 챗봇을 포함한 모노레포 보일러플레이트입니다.

## 아키텍처와 포트 규약

| 서비스 / 패키지 | 스택 | 포트 | 역할 |
| --- | --- | --- | --- |
| `apps/auth` | Go, Gin, Huma v2 | `http://localhost:8080` | 데모 JWT 발급·검증, OpenAPI 3.1 (`/openapi.json`, `/docs`) |
| `apps/backend-api` | TypeScript, NestJS, SQLite WAL | `http://localhost:3001` | 테넌트 격리 ERP CRUD (`items`, `orders`), UI 전용 삭제 허용 |
| `apps/agent-api` | TypeScript, NestJS, LangGraph | `http://localhost:3002` | 동적 MCP 툴 인가, OpenGateway·Mock LLM 전략, SSE 스트리밍 |
| `apps/web` | TypeScript, React, Vite | `http://localhost:5173` | Toss 디자인 시스템(TDS) 기반 미니 ERP 화면과 FAB 스크립트 로더 |
| `apps/agent-web` | TypeScript, React, Vite IIFE | `http://localhost:5174` | Shadow DOM 격리 FAB 챗봇 (`dist/widget.js`) |
| `packages/shared-types` | TypeScript, Zod | - | JWT 클레임, MCP 툴 정책 테이블, ERP DTO, SSE 이벤트 계약 |
| `packages/ui` | React, CSS Variables | - | TDS 토큰(`tokens.css`)과 공용 UI 컴포넌트 8종 |

## 사전 요구 사항

- Node.js `>= 22.5.0` (`node:sqlite` 내장 모듈 사용)
- pnpm `>= 9.0.0`
- Go `>= 1.24`
- Docker (선택 사항, Redis를 붙일 때만 사용)

## 설치와 로컬 실행

1. 환경 변수 파일을 복사합니다. 기본 설정은 `MOCK_LLM=true`와 로컬 SQLite WAL 모드이므로 API 키나 Redis 없이 실행됩니다.

```bash
cp .env.example .env
```

2. 의존성을 설치합니다.

```bash
pnpm install
```

3. SQLite 시드 데이터를 생성합니다. 초기 상태로 되돌리려면 `--reset` 플래그를 붙입니다.

```bash
pnpm seed
# 초기화 후 재시드
node scripts/seed.mjs --reset
```

4. 5개 서비스를 한 번에 실행합니다.

```bash
pnpm dev:all
```

5. 브라우저에서 아래 주소에 접속합니다.

- 미니 ERP UI + FAB 위젯: `http://localhost:5173`
- Auth OpenAPI 3.1 문서: `http://localhost:8080/docs`
- Auth OpenAPI 스펙: `http://localhost:8080/openapi.json`
- FAB 위젯 IIFE 번들: `http://localhost:5174/widget.js`

## OpenGateway 실모델과 선택적 Redis 설정

### OpenGateway 전환

`.env`에서 `MOCK_LLM=false`로 변경하고 API 키를 입력합니다. 레퍼런스는 `https://opengateway.ai/docs/reference/guides/overview`입니다.

```dotenv
MOCK_LLM=false
OPENGATEWAY_API_KEY=your-opengateway-api-key
OPENGATEWAY_BASE_URL=https://apis.opengateway.ai/v1

# 기본 모델
LLM_MODEL=deepseek/deepseek-v4.1-flash-eco

# 자동 라우팅 폴백 모델 활성화 시 true로 전환
LLM_USE_AUTOROUTE=false
LLM_AUTOROUTE_MODEL=deepseek/deepseek-v4.1-flash-autoroute

# 프로토콜 전략 교체: chat_completions | responses | messages
LLM_PROTOCOL=chat_completions
```

### 선택적 Redis 활성화

Redis가 꺼져 있거나 `REDIS_URL`이 비어 있으면 `agent-api`는 자동으로 `InMemoryPubSubAdapter`로 폴백합니다. Redis 팬아웃을 켜려면 아래 명령을 실행합니다.

```bash
docker compose up -d redis
```

`.env`에 `REDIS_URL=redis://localhost:6379`를 추가하고 `agent-api`를 재시작합니다.

## 빌드, 타입 체크, 단위 테스트

```bash
pnpm build:all
pnpm typecheck
pnpm test:unit
```

## 필수 4가지 검증 시나리오

5개 서비스가 `pnpm dev:all`로 실행 중인 상태에서 자동 검증 스크립트로 모든 시나리오를 한 번에 확인할 수 있습니다.

```bash
pnpm verify:scenarios
```

아래는 각 시나리오의 수동 curl 및 UI 검증 방법입니다.

### 시나리오 1. `viewer` 계정 `/` 메뉴 미노출과 `POST /mcp/call` 직접 호출 403 차단

1. `tenant-a-viewer` JWT를 발급합니다.

```bash
VIEWER_TOKEN=$(curl -s -X POST http://localhost:8080/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"preset_id":"tenant-a-viewer"}' | node -e "const d = JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.token)")
```

2. 허용 툴 목록을 조회합니다. `list_items`만 반환되며 `update_item_stock`은 노출되지 않습니다.

```bash
curl -s http://localhost:3002/mcp/tools \
  -H "Authorization: Bearer $VIEWER_TOKEN"
```

3. `POST /mcp/call`로 `update_item_stock`을 직접 호출합니다. `403 Forbidden`이 반환됩니다.

```bash
curl -i -X POST http://localhost:3002/mcp/call \
  -H "Authorization: Bearer $VIEWER_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"update_item_stock","arguments":{"item_id":"ITEM-A1","stock":99}}'
```

### 시나리오 2. `tenant-a` JWT로 `tenant-b` 데이터 조회·수정 시도 차단

1. `tenant-a-admin` JWT를 발급합니다.

```bash
ADMIN_A_TOKEN=$(curl -s -X POST http://localhost:8080/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"preset_id":"tenant-a-admin"}' | node -e "const d = JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.token)")
```

2. `tenant-b` 품목(`ITEM-B1`) 조회와 수정을 시도합니다. 두 요청 모두 `404`로 차단되며 `tenant-b` 데이터는 변경되지 않습니다.

```bash
curl -i http://localhost:3001/items/ITEM-B1 \
  -H "Authorization: Bearer $ADMIN_A_TOKEN"

curl -i -X PATCH http://localhost:3001/items/ITEM-B1 \
  -H "Authorization: Bearer $ADMIN_A_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"stock":999}'
```

### 시나리오 3. 에이전트에게 품목 삭제 요청 시 삭제 미실행과 UI 삭제 안내 반환

1. SSE 스트림으로 삭제를 요청합니다. LangGraph가 삭제 의도를 차단하고 `"보안 정책상 삭제는 에이전트로 실행할 수 없습니다. 화면의 삭제 버튼을 직접 눌러주세요."` 문구를 스트리밍합니다.

```bash
curl -N -X POST http://localhost:3002/agent/stream \
  -H "Authorization: Bearer $ADMIN_A_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"message":"품목 삭제해줘 ITEM-A1"}'
```

2. `POST /mcp/call`로 `delete_item`을 직접 호출해도 `PolicyEngine`이 `403 Forbidden`과 동일한 안내 문구를 반환합니다.

```bash
curl -i -X POST http://localhost:3002/mcp/call \
  -H "Authorization: Bearer $ADMIN_A_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"delete_item","arguments":{"id":"ITEM-A1"}}'
```

### 시나리오 4. `apps/web`에서 `admin` ↔ `viewer` 전환 시 FAB 위젯 `/` 메뉴 즉시 갱신

1. 브라우저에서 `http://localhost:5173`을 엽니다.
2. 우측 하단 **AI 어시스턴트** 버튼을 눌러 FAB 챗봇을 엽니다.
3. 상단 프리셋에서 **Tenant A · Admin**이 선택된 상태로 채팅 입력창에 `/`를 입력합니다. `/list_items`, `/create_order`, `/update_item_stock` 3개가 표시됩니다.
4. 페이지를 새로고침하지 않고 상단 프리셋에서 **Tenant A · Viewer**를 클릭합니다.
5. `auth:changed` 이벤트가 위젯에 전달되어 허용 MCP 툴 배지와 `/` 팝업 목록이 즉시 `/list_items` 1개로 갱신됩니다.
6. **Tenant A · Admin**을 다시 클릭하면 `/list_items`, `/create_order`, `/update_item_stock` 3개가 즉시 복원됩니다.
