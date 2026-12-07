# itch.io 업로드 안내 (Rice Sort)

업로드할 파일은 모두 `F:\claude\media\ricesort\itch\`에 있다(저장소 밖).

| 파일 | 쓰는 곳 |
|---|---|
| `ricesort-web.zip` | Uploads (게임 본체). 다시 만들 때: `powershell -ExecutionPolicy Bypass -File make-itch-zip.ps1` |
| `cover-630x500.png` | Cover image |
| `screenshot-2-sorting.png`, `screenshot-3-almost.png`, `screenshot-4-mobile.png`, `screenshot-1-start.png` | Screenshots (이 순서로) |

## 올리는 순서

itch.io 로그인 → 오른쪽 위 메뉴 → **Upload new project**

1. **Title:** `Rice Sort`
2. **Project URL:** `hanpangames.itch.io/ricesort`
3. **Short description or tagline:** 아래 "한 줄 설명" 붙여넣기
4. **Classification:** Games
5. **Kind of project:** HTML
6. **Release status:** Released
7. **Pricing:** `$0 or donate` (무료 + 원하면 후원). 추천 금액은 비워 두거나 $2
8. **Uploads:** `ricesort-web.zip` 올리고 **This file will be played in the browser** 체크
9. **Embed options**
   - Viewport dimensions: `960` × `540`
   - **Mobile friendly** 체크, Orientation: **Landscape**
   - **Fullscreen button** 체크
   - Automatically start on page load: 끄기 (방문자가 Run game을 눌러야 시작. 소리도 그때 켜짐)
   - Enable scrollbars: 끄기
10. **Details**
    - Description: 아래 "설명" 붙여넣기
    - Genre: `Simulation` (또는 `Puzzle`)
    - Tags: 아래 "태그"
    - **AI generation disclosure:** 이 게임 코드는 Claude(AI)와 함께 작성했다. 그림과 소리는 코드가 그리고 만든 것. itch.io가 묻는 항목에 사실대로 답한다 (항목 이름은 itch.io 화면에서 확인)
11. **Cover image:** `cover-630x500.png`
12. **Screenshots:** 위 순서대로 4장
13. **Community:** Comments 켜기
14. **Visibility & access:** 처음엔 **Draft**로 저장 → 미리보기에서 확인 → 출시할 때 **Public**으로 바꾸고 저장

> Draft로 저장해 두면 나만 보인다. 공개 시각은 Public으로 바꾸는 순간이라, SNS 홍보와 같은 날에 맞춰 바꾸면 된다.

## Draft 미리보기에서 확인할 것

- Run game → Start → 왼쪽·오른쪽 버튼 드래그로 쌀알이 밀리는지 (오른쪽 버튼 메뉴가 뜨지 않는지)
- Fullscreen 버튼으로 전체 화면이 되는지
- 폰으로 페이지를 열어 모바일판(젓가락 1개)으로 나오는지, 가로로 플레이되는지
- 소리가 나는지, M으로 음소거되는지

---

## 한 줄 설명 (Short description)

```
Sort black and white rice with chopsticks.
```

## 설명 (Description)

```
Black rice and white rice are all mixed up. Push the black grains to the left and the white grains to the right with a pair of chopsticks.

No timer, no score, no game over. When everything is sorted, a bigger handful falls in. Sort for a minute, or zone out for an hour.

Every grain is simulated, so piles slide, spin and spill like real rice.

HOW TO PLAY
PC: the left mouse button moves the left chopstick, the right mouse button the right one. Hold and drag to push the rice.
Phone and tablet: touch and drag to move the chopstick. Plays in landscape.
R: start over · H: controls · M: mute

More games: https://hanpangames.github.io/
```

## 태그 (Tags, 최대 10개)

```
physics, relaxing, sorting, satisfying, casual, cozy, chopsticks, food, mouse, minimalist
```
