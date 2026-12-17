# Copilot Usage 0.1.0

SillyTavern용 사용자 확장 시험판. 별도 서버 플러그인 없이 실행 중인 copilot-api에서 사용량을 읽는다.

![녹색 플로팅 예시](preview.png)

## 설치

SillyTavern의 **확장 관리 → 확장 설치**에 아래 주소를 입력하고 새로고침한다.

```text
https://github.com/IllIlIlIlllIII/Copilot-Usage
```

## 처음 연결하기

1. 같은 기기의 http://127.0.0.1:4141/usage 에서 응답이 오는지 확인한다. 다른 주소라면 연결 및 사용량 기준에서 서버 주소만 입력한다. 토큰은 입력하지 않는다.
2. 첫 성공 조회가 오늘 기준이다. GitHub에서 표시 단위를 대조한다. credits_used 없이 잔여량만 제공하는 계정은 실제 크레딧 단위임을 확인한 경우에만 확인란을 켠다. 요청 횟수 기반 플랜은 지원하지 않는다.
3. 필요하면 일일 한도와 차단 모드를 직접 설정한다. 초기 한도는 비어 있다. 녹색은 정상, 주황은 경고, 빨강은 차단, 회색은 조회 중이거나 조회 실패다.

## 제한

- 1D는 오늘 첫 성공 조회 이후 추정 사용량이고 1M은 월 총배정량이다. 60초 간격으로 보이는 탭에서 조회한다. 프록시 반영 지연과 탭 간 동시 사용에 따라 차이가 날 수 있다.
- 차단은 Chat Completion의 Custom 연결 주소가 설정 서버와 일치하고 생성 인터셉터를 거칠 때만 동작한다. 조회 실패 시 경고 후 허용한다. 서버 차원의 강제 한도가 아니다.
- 계정 식별 정보가 없으면 계정 교체 시 직접 기준을 재설정한다. 개인 식별자 해시 계산에는 localhost 또는 HTTPS 환경이 필요하다.
- 비공식 프록시 이용에는 계정 제한 위험이 있다. 응답 전문과 인증 정보를 공유하지 않는다.

## 개발

Node.js 24에서 node --test tests/*.mjs 실행. 실기 연결과 WebView 렌더링은 미검증이다. 원본 참고 자료는 [Codex Usage](https://github.com/STLoft/Codex-Usage)와 [copilot-api](https://github.com/ericc-ch/copilot-api)이며 원본 라이선스는 LICENSE-STLoft에 포함했다.
