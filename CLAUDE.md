# Rice Sort

세션 시작 시 `DESIGN.md`(기획)를 먼저 읽는다. 기획이 바뀌면 `DESIGN.md`의 결정 사항과 변경 기록을 함께 갱신한다.

- 게임: `/` (`index.html`) + `js/game.js`. 빌드 없음.
- 홍보·배포 계획과 계정(Hanpan / hanpangames)은 상위 폴더 `F:\claude\CLAUDE.md`, `F:\claude\notes\PROMOTION.md` 참고.
- `prototype` 브랜치는 프로토타입 보관용. 작업은 `main`에서 한다.
- 배포: https://hanpangames.github.io/ricesort/ — main에 push하면 GitHub Pages가 1분쯤 뒤 갱신. 원격은 hanpangames 계정(gh 활성 계정 확인). 커밋 작성자는 Hanpan (이 저장소 git config에 설정됨)
- js 파일을 바꿔서 배포할 때는 `index.html`의 `<script src="js/...?v=N">` 숫자를 올린다. 안 올리면 폰·브라우저가 캐시된 예전 코드를 최대 10분간 계속 씀(Pages는 max-age=600).
- 로컬 실행: `powershell -ExecutionPolicy Bypass -File serve.ps1` → http://localhost:8766/
  (이 PC에는 Python/Node가 없어서 PowerShell 정적 서버를 쓴다. colormatch는 8765 포트.)

## 배우면서 일하기 (사용자 결정 2026-12-18)
게임 기획·아트 디렉션을 정하는 대화에서는 hanpangames/notes `CLAUDE.md`의 "배우면서 일하기" 규칙을 따른다 (코딩·문서·커밋·일정에는 끔). 핵심:
1. 바로 만들지 말고 방향이 다른 안 3개와 그 분야 용어를 먼저 보여 준다.
2. 결과물 뒤에 고른 이유, 버린 대안, 트레이드오프를 2~3줄.
3. 기대와 다를 때 원인을 3줄로 먼저 설명하고 고친다.
처음 나온 용어만 예시와 함께 자세히, 설명한 용어는 notes `GLOSSARY.md`에 적는다.
