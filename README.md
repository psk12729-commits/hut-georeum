# 헛걸음

AI가 추천한 식당과 카페 가운데 이미 폐업 신고가 끝난 집을 동네별로 알려 주는 사이트입니다. AI가 알려 준 맛집으로 출발하기 직전에 여는 용도입니다.

https://hut-georeum.norootsfarm-onestore-web.workers.dev

## 무엇을 하나

[GenRank.com](https://www.genrank.com/ko-kr) API는 매주 여러 AI에게 "강릉 한식 맛집 추천해 줘" 같은 질문을 던지고 답을 그대로 보관합니다. 이 저장소는 그 답에 나온 가게 이름을 행정안전부 인허가 기록 약 304만 건과 맞춰 봅니다.

- 동네를 고르면 골목이 나옵니다. 불 켜진 집은 영업 기록이 있고, 셔터 내린 집은 폐업 신고가 끝났습니다.
- 셔터를 누르면 폐업일, 신고 주소, AI가 이번 주에 한 말, 같은 자리에 새로 들어온 가게가 나옵니다.
- 가까운 영업 중 가게와 길찾기로 이어집니다.
- AI에게 받은 답을 붙여 넣으면 그 안에서 폐업한 집을 찾습니다. 붙인 글은 브라우저 밖으로 나가지 않습니다.

## 폐업으로 보는 기준

멀쩡한 가게를 폐업했다고 쓰면 안 되므로 의심스러우면 뺍니다.

1. 같은 지역에 같은 이름이나 그 이름을 포함한 영업 기록이 하나라도 있으면 뺀다.
2. 2023년 이후 폐업했고 90일 넘게 영업한 기록만 본다. 축제 부스와 팝업은 뺀다.
3. AI가 답에서 말한 동네나 도로명이 신고 주소와 다르면 뺀다.
4. 전국에 같은 이름이 많으면 AI가 말한 위치까지 맞을 때만 남긴다.
5. 같은 자리에 비슷한 이름이 다시 신고돼 있으면 뺀다. 간판만 바꾼 집일 수 있다.
6. 카페를 물었는데 고깃집 기록인 경우처럼 업종이 어긋나면 뺀다.

그래도 이름을 바꿔 옮긴 집은 틀릴 수 있습니다.

## 실행

Node 22 이상과 크롬이 필요합니다.

```bash
npm install
cp .env.example .env      # GENRANK_API_KEY 와 SITE 를 채운다
npm run update            # 받기, 대조, 만들기. 결과는 dist/
```

`npm run update`는 GenRank.com의 새 주 측정이 끝났을 때만 자료를 다시 받습니다. 바로 돌려 보려면 `npm run update -- --force`를 씁니다. 인허가 파일이 약 940MB라 처음에는 몇 분 걸립니다.

| 파일 | 하는 일 |
|---|---|
| `fetch.mjs` | GenRank.com API에서 지역별 답을 받는다 |
| `license.mjs` | 공공데이터포털에서 인허가 파일을 받는다 |
| `match.mjs` | 이름과 지역으로 폐업 후보를 찾는다 (기준 1, 2) |
| `verify.mjs` | 후보를 다시 거른다 (기준 3~6) |
| `build.mjs`, `og.mjs` | 정적 페이지와 공유 그림을 만든다 |

## 쓴 GenRank.com API 경로

- `GET /api/v2/runs?language=ko&scope=regional` 새 주 측정이 끝났는지 확인
- `GET /api/v2/regions?language=ko` 지역 목록
- `GET /api/v2/questions/results?slugs=…&region_id=…&language=ko` 질문별 AI 답변과 가게 이름

키는 자료를 받을 때만 쓰고 사이트에는 들어가지 않습니다. 받은 원자료도 저장소에 올리지 않습니다.

## 출처와 사용한 도구

- AI 답변: [GenRank.com](https://www.genrank.com/ko-kr)
- 폐업·영업 기록: 행정안전부 [지방행정 인허가 데이터](https://www.data.go.kr/data/15096283/standard.do), 이용허락범위 제한 없음
- 글꼴: Do Hyeon, Gothic A1 (Google Fonts, SIL OFL)
- 기획 보조, 코드와 문구 작성에 Claude Code를 썼습니다. 그림은 모두 CSS로 그렸습니다.
