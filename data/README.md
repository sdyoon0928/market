# data 폴더

DB에 넣을 원본 파일을 두는 곳입니다. 이 안내 파일만 GitHub에 올라가고, **데이터 파일은 올라가지 않습니다** (`.gitignore`).

| 파일 | 쓰임 |
|---|---|
| `전통시장_상가매칭_광주전남_FULL.csv` | 광주·전남 시장 목록 |
| `점포상세_입력_대표시장4곳_…_v1.5.xlsx` | 대표 시장 4곳 점포. 새 버전을 함께 두면 이름순 마지막 파일을 읽음 |

원본은 구글 드라이브 `02_AI전통시장여행플래너(7월·11월)`에도 있습니다.

## DB에 넣기

```
docker compose up -d --build
docker compose exec api python -m app.tools.load_data --dry-run   # 미리 보기
docker compose exec api python -m app.tools.load_data             # 저장
```

엑셀을 고친 뒤 다시 실행하면 바뀐 값만 덮어씁니다. 중복되지 않습니다.
