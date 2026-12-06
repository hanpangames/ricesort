# Rice Sort

세션 시작 시 `DESIGN.md`(기획)를 먼저 읽는다. 기획이 바뀌면 `DESIGN.md`의 결정 사항과 변경 기록을 함께 갱신한다.

- 게임: `/` (`index.html`) + `js/game.js`. 빌드 없음.
- 홍보·배포 계획과 계정(Hanpan / hanpangames)은 상위 폴더 `F:\claude\CLAUDE.md`, `F:\claude\PROMOTION.md` 참고.
- `prototype` 브랜치는 프로토타입 보관용. 작업은 `main`에서 한다.
- 로컬 실행: `powershell -ExecutionPolicy Bypass -File serve.ps1` → http://localhost:8766/
  (이 PC에는 Python/Node가 없어서 PowerShell 정적 서버를 쓴다. colormatch는 8765 포트.)
