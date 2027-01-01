# dev-jinah.github.io

한진아 기술 블로그 (한국어 / English). VitePress로 만듭니다.

```bash
npm install
npm run dev      # 로컬에서 보기
npm run build    # 빌드
```

- 한국어 글: `docs/posts/`, 영어 글: `docs/en/posts/` (같은 파일 이름을 쓰면 언어 전환이 이어집니다)
- 주제 이름: `docs/.vitepress/theme/categories.mjs`
- `main`에 올리면 GitHub Actions가 배포합니다. 저장소 Settings > Pages > Source를 GitHub Actions로 한 번 바꿔야 합니다.
