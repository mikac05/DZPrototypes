# 场景案例规格

体育类型登记在 `06-SPORTS-309-REGISTRY.json`。309 个 gamma 标识都没有同时写明节次、加时和作废的公开结算，家族全部留空，状态是 `OPEN`。`moneyline`、`spreads`、`totals` 只有盘口外形的句子，降级成基础二元报价；其余标识只读。

下面 18 个案例的数字给 Wave 1 用。买入费率 0.02，卖出和 Cash Out 费率 0.01，分进位用 `engine/trade.js` 的 `moneyCents`，冻结估算用 `mocks/lifecycle.ts` 的 `ceilCents`。拆分、合并、负风险转换、领取不收手续费。

每个案例从 100.00 USDT 起算。核对用这两条：`availableCashCents + frozenCashCents = walletCents`，`walletCents + openCostCents = 10000 + realizedPnlCents`。费用另记在 `cumulativeFeeCents`，不从现金里再减一次。

观测对象都标 `isSynthetic: true`。体育 OPEN 类型上的比分和球员点数只供图，不参与结算。GTD 按 [下单说明](https://docs.polymarket.com/trading/orders/create) 留 60 秒安全缓冲，声明到期至少晚 180 秒。当前 `mocks/lifecycle.ts` 还没有这道缓冲。Combo 官方接受窗口是 10 秒，见 [Combo 说明](https://docs.polymarket.com/trading/combos/overview)。本波次 Demo 倒计时按任务书用 15 秒。单腿 50/50 乘 0.50、作废腿从乘积移除，是 Demo 合同；公开页没有给出这条派彩公式。

| 05 的行 | 案例 |
| --- | --- |
| 独立二元、新闻、娱乐 | fx-01-independent-both-true、fx-02-wide-spread-vwap |
| 互斥穷尽、多候选人、冠军 | fx-03-negrisk-other |
| 指定日期、首次发生、多个截止日 | fx-04-deadline-inversion、fx-05-first-occurrence |
| 涨跌、阈值、触及、价格区间 | fx-06-touch-and-close、fx-07-price-ranges、inputs:up-down-tie |
| 利率、气温、计数、提及次数 | fx-08-rate-buckets、fx-09-temperature-empty、fx-10-mention-count |
| 体育/电竞 | fx-11-sports-open-lock、inputs:sports-evaluators |
| 组合 Combo | fx-12-combo-half-leg、fx-13-combo-void-leg、inputs:rfq-sell |
| 即时与限价 | fx-14-fok-fak、fx-15-resting-and-post-only |
| 持仓、转换、最终结算 | fx-03-negrisk-other、fx-16-positions-claim |
| Auto TP/SL | fx-17-auto-tp-sl |
| 鲸鱼跟单快选 | fx-18-whale-prefill |

`fixture` 代码块是验收数字。表内金额是同一组分，单位 USDT。有报价的步骤带 `book`：买盘价格从高到低，卖盘从低到高，`size` 是股数，`lastTrade` 是最后成交。

## fx-01-independent-both-true

两条新闻可以同时为真。两个 Yes 都成交并都判真。报价合计不是 100%，也不改写。

关系 `INDEPENDENT`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": false,
    "unit": null,
    "timeZone": "UTC",
    "sample": null,
    "start": null,
    "status": "NO_UNDERLYING",
    "points": [],
    "delay": null
  },
  "monotonicitySkew": false
}
```

### both-yes

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 95.82 | 0.00 | 95.82 | 4.18 | 0.00 | 0.08 |
| buy | OK | 90.11 | 0.00 | 90.11 | 9.89 | 0.00 | 0.19 |
| status | OK | 90.11 | 0.00 | 90.11 | 9.89 | 0.00 | 0.19 |
| status | OK | 90.11 | 0.00 | 90.11 | 9.89 | 0.00 | 0.19 |
| claim | OK | 100.11 | 0.00 | 100.11 | 5.71 | 5.82 | 0.19 |
| claimReplay | CLAIM_REPLAY | 100.11 | 0.00 | 100.11 | 5.71 | 5.82 | 0.19 |
| status | OK | 100.11 | 0.00 | 100.11 | 5.71 | 5.82 | 0.19 |
| status | OK | 100.11 | 0.00 | 100.11 | 5.71 | 5.82 | 0.19 |
| claim | OK | 110.11 | 0.00 | 110.11 | 0.00 | 10.11 | 0.19 |

```fixture
{
  "id": "fx-01-independent-both-true",
  "case": "both-yes",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9582,
      "frozenCashCents": 0,
      "walletCents": 9582,
      "openCostCents": 418,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 8,
      "positions": [
        {
          "market": "statement",
          "side": "YES",
          "shares": 10,
          "costCents": 418
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.3900",
        "bestAsk": "0.4100",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4000",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3900",
            "size": 100
          },
          {
            "price": "0.3800",
            "size": 80
          }
        ],
        "asks": [
          {
            "price": "0.4100",
            "size": 90
          },
          {
            "price": "0.4300",
            "size": 70
          }
        ],
        "lastTrade": "0.4000"
      },
      "feeDeltaCents": 8,
      "filledShares": 10,
      "cancelledShares": 0,
      "limitCents": 41
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9011,
      "frozenCashCents": 0,
      "walletCents": 9011,
      "openCostCents": 989,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 19,
      "positions": [
        {
          "market": "statement",
          "side": "YES",
          "shares": 10,
          "costCents": 418
        },
        {
          "market": "cast",
          "side": "YES",
          "shares": 10,
          "costCents": 571
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.5400",
        "bestAsk": "0.5600",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.5500",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.5400",
            "size": 80
          }
        ],
        "asks": [
          {
            "price": "0.5600",
            "size": 40
          }
        ],
        "lastTrade": "0.5500"
      },
      "feeDeltaCents": 11,
      "filledShares": 10,
      "cancelledShares": 0,
      "limitCents": 56
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9011,
      "frozenCashCents": 0,
      "walletCents": 9011,
      "openCostCents": 989,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 19,
      "positions": [
        {
          "market": "statement",
          "side": "YES",
          "shares": 10,
          "costCents": 418
        },
        {
          "market": "cast",
          "side": "YES",
          "shares": 10,
          "costCents": 571
        }
      ],
      "frozenShares": [],
      "market": "statement",
      "status": "PROPOSED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9011,
      "frozenCashCents": 0,
      "walletCents": 9011,
      "openCostCents": 989,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 19,
      "positions": [
        {
          "market": "statement",
          "side": "YES",
          "shares": 10,
          "costCents": 418
        },
        {
          "market": "cast",
          "side": "YES",
          "shares": 10,
          "costCents": 571
        }
      ],
      "frozenShares": [],
      "market": "statement",
      "status": "RESOLVED",
      "resolution": "YES"
    },
    {
      "op": "claim",
      "code": null,
      "availableCashCents": 10011,
      "frozenCashCents": 0,
      "walletCents": 10011,
      "openCostCents": 571,
      "realizedPnlCents": 582,
      "cumulativeFeeCents": 19,
      "positions": [
        {
          "market": "cast",
          "side": "YES",
          "shares": 10,
          "costCents": 571
        }
      ],
      "frozenShares": [],
      "creditCents": 1000,
      "feeDeltaCents": 0
    },
    {
      "op": "claimReplay",
      "code": "CLAIM_REPLAY",
      "availableCashCents": 10011,
      "frozenCashCents": 0,
      "walletCents": 10011,
      "openCostCents": 571,
      "realizedPnlCents": 582,
      "cumulativeFeeCents": 19,
      "positions": [
        {
          "market": "cast",
          "side": "YES",
          "shares": 10,
          "costCents": 571
        }
      ],
      "frozenShares": [],
      "creditCents": 0
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 10011,
      "frozenCashCents": 0,
      "walletCents": 10011,
      "openCostCents": 571,
      "realizedPnlCents": 582,
      "cumulativeFeeCents": 19,
      "positions": [
        {
          "market": "cast",
          "side": "YES",
          "shares": 10,
          "costCents": 571
        }
      ],
      "frozenShares": [],
      "market": "cast",
      "status": "PROPOSED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 10011,
      "frozenCashCents": 0,
      "walletCents": 10011,
      "openCostCents": 571,
      "realizedPnlCents": 582,
      "cumulativeFeeCents": 19,
      "positions": [
        {
          "market": "cast",
          "side": "YES",
          "shares": 10,
          "costCents": 571
        }
      ],
      "frozenShares": [],
      "market": "cast",
      "status": "RESOLVED",
      "resolution": "YES"
    },
    {
      "op": "claim",
      "code": null,
      "availableCashCents": 11011,
      "frozenCashCents": 0,
      "walletCents": 11011,
      "openCostCents": 0,
      "realizedPnlCents": 1011,
      "cumulativeFeeCents": 19,
      "positions": [],
      "frozenShares": [],
      "creditCents": 1000,
      "feeDeltaCents": 0
    }
  ]
}
```

## fx-02-wide-spread-vwap

大价差用最后成交，买入仍走卖盘。价差 0.16 时参考价用最后成交 0.33，并标 Wide Spread。FOK 的可执行价是卖盘 VWAP，不是 0.33。价差刚好 0.10 的对照盘仍用中间价。

关系 `INDEPENDENT`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": false,
    "unit": null,
    "timeZone": "UTC",
    "sample": null,
    "start": null,
    "status": "NO_UNDERLYING",
    "points": [],
    "delay": null
  },
  "monotonicitySkew": false
}
```

### wide-buy

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| quoteBook | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 95.06 | 0.00 | 95.06 | 4.94 | 0.00 | 0.10 |

```fixture
{
  "id": "fx-02-wide-spread-vwap",
  "case": "wide-buy",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "quoteBook",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "market": "boundary",
      "quote": {
        "bestBid": "0.4000",
        "bestAsk": "0.5000",
        "spread": "0.1000",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4500",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.4000",
            "size": 50
          }
        ],
        "asks": [
          {
            "price": "0.5000",
            "size": 50
          }
        ],
        "lastTrade": "0.2000"
      },
      "trigger": null
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9506,
      "frozenCashCents": 0,
      "walletCents": 9506,
      "openCostCents": 494,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 10,
      "positions": [
        {
          "market": "wide",
          "side": "YES",
          "shares": 10,
          "costCents": 494
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.3000",
        "bestAsk": "0.4600",
        "spread": "0.1600",
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE",
        "reference": "0.3300",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3000",
            "size": 100
          }
        ],
        "asks": [
          {
            "price": "0.4600",
            "size": 4
          },
          {
            "price": "0.5000",
            "size": 20
          }
        ],
        "lastTrade": "0.3300"
      },
      "feeDeltaCents": 10,
      "filledShares": 10,
      "cancelledShares": 0,
      "limitCents": 50
    }
  ]
}
```

## fx-03-negrisk-other

负风险转换，含 Other 与待命名。待命名没有市场，不能下单，转换也不给它铸份额。1 股 No on A 换成 B 与 Other 各 1 股 Yes。Other 胜出。A 在 Other 已胜后不能再判胜。

关系 `MUTUALLY_EXCLUSIVE_EXHAUSTIVE`。negRisk `{"qualified":true,"augmented":true,"named":["candidate-a","candidate-b"],"other":"other","placeholder":"待命名","placeholderTradeable":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": false,
    "unit": null,
    "timeZone": "UTC",
    "sample": null,
    "start": null,
    "status": "NO_UNDERLYING",
    "points": [],
    "delay": null
  },
  "monotonicitySkew": false
}
```

### convert-other

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| convert | NOT_ELIGIBLE | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| placeholder | PLACEHOLDER_NOT_TRADEABLE | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 99.69 | 0.00 | 99.69 | 0.31 | 0.00 | 0.01 |
| convert | OK | 99.69 | 0.00 | 99.69 | 0.31 | 0.00 | 0.01 |
| status | OK | 99.69 | 0.00 | 99.69 | 0.31 | 0.00 | 0.01 |
| status | OK | 99.69 | 0.00 | 99.69 | 0.31 | 0.00 | 0.01 |
| status | OK | 99.69 | 0.00 | 99.69 | 0.31 | 0.00 | 0.01 |
| status | EXCLUSIVE_CONFLICT | 99.69 | 0.00 | 99.69 | 0.31 | 0.00 | 0.01 |
| status | OK | 99.69 | 0.00 | 99.69 | 0.31 | 0.00 | 0.01 |
| status | OK | 99.69 | 0.00 | 99.69 | 0.31 | 0.00 | 0.01 |
| status | OK | 99.69 | 0.00 | 99.69 | 0.31 | 0.00 | 0.01 |
| status | OK | 99.69 | 0.00 | 99.69 | 0.31 | 0.00 | 0.01 |
| claim | OK | 100.69 | 0.00 | 100.69 | 0.16 | 0.85 | 0.01 |
| claimReplay | CLAIM_REPLAY | 100.69 | 0.00 | 100.69 | 0.16 | 0.85 | 0.01 |
| claim | OK | 100.69 | 0.00 | 100.69 | 0.00 | 0.69 | 0.01 |

```fixture
{
  "id": "fx-03-negrisk-other",
  "case": "convert-other",
  "relation": "MUTUALLY_EXCLUSIVE_EXHAUSTIVE",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "convert",
      "code": "NOT_ELIGIBLE",
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "placeholder",
      "code": "PLACEHOLDER_NOT_TRADEABLE",
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9969,
      "frozenCashCents": 0,
      "walletCents": 9969,
      "openCostCents": 31,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "candidate-a",
          "side": "NO",
          "shares": 1,
          "costCents": 31
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.2800",
        "bestAsk": "0.3000",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.2900",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.2800",
            "size": 10
          }
        ],
        "asks": [
          {
            "price": "0.3000",
            "size": 10
          }
        ],
        "lastTrade": "0.2900"
      },
      "feeDeltaCents": 1,
      "filledShares": 1,
      "cancelledShares": 0,
      "limitCents": 30
    },
    {
      "op": "convert",
      "code": null,
      "availableCashCents": 9969,
      "frozenCashCents": 0,
      "walletCents": 9969,
      "openCostCents": 31,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "candidate-b",
          "side": "YES",
          "shares": 1,
          "costCents": 16
        },
        {
          "market": "other",
          "side": "YES",
          "shares": 1,
          "costCents": 15
        }
      ],
      "frozenShares": [],
      "feeDeltaCents": 0
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9969,
      "frozenCashCents": 0,
      "walletCents": 9969,
      "openCostCents": 31,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "candidate-b",
          "side": "YES",
          "shares": 1,
          "costCents": 16
        },
        {
          "market": "other",
          "side": "YES",
          "shares": 1,
          "costCents": 15
        }
      ],
      "frozenShares": [],
      "market": "other",
      "status": "PROPOSED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9969,
      "frozenCashCents": 0,
      "walletCents": 9969,
      "openCostCents": 31,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "candidate-b",
          "side": "YES",
          "shares": 1,
          "costCents": 16
        },
        {
          "market": "other",
          "side": "YES",
          "shares": 1,
          "costCents": 15
        }
      ],
      "frozenShares": [],
      "market": "other",
      "status": "RESOLVED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9969,
      "frozenCashCents": 0,
      "walletCents": 9969,
      "openCostCents": 31,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "candidate-b",
          "side": "YES",
          "shares": 1,
          "costCents": 16
        },
        {
          "market": "other",
          "side": "YES",
          "shares": 1,
          "costCents": 15
        }
      ],
      "frozenShares": [],
      "market": "candidate-a",
      "status": "PROPOSED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": "EXCLUSIVE_CONFLICT",
      "availableCashCents": 9969,
      "frozenCashCents": 0,
      "walletCents": 9969,
      "openCostCents": 31,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "candidate-b",
          "side": "YES",
          "shares": 1,
          "costCents": 16
        },
        {
          "market": "other",
          "side": "YES",
          "shares": 1,
          "costCents": 15
        }
      ],
      "frozenShares": []
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9969,
      "frozenCashCents": 0,
      "walletCents": 9969,
      "openCostCents": 31,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "candidate-b",
          "side": "YES",
          "shares": 1,
          "costCents": 16
        },
        {
          "market": "other",
          "side": "YES",
          "shares": 1,
          "costCents": 15
        }
      ],
      "frozenShares": [],
      "market": "candidate-a",
      "status": "DISPUTED",
      "resolution": null
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9969,
      "frozenCashCents": 0,
      "walletCents": 9969,
      "openCostCents": 31,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "candidate-b",
          "side": "YES",
          "shares": 1,
          "costCents": 16
        },
        {
          "market": "other",
          "side": "YES",
          "shares": 1,
          "costCents": 15
        }
      ],
      "frozenShares": [],
      "market": "candidate-a",
      "status": "RESOLVED",
      "resolution": "NO"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9969,
      "frozenCashCents": 0,
      "walletCents": 9969,
      "openCostCents": 31,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "candidate-b",
          "side": "YES",
          "shares": 1,
          "costCents": 16
        },
        {
          "market": "other",
          "side": "YES",
          "shares": 1,
          "costCents": 15
        }
      ],
      "frozenShares": [],
      "market": "candidate-b",
      "status": "PROPOSED",
      "resolution": "NO"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9969,
      "frozenCashCents": 0,
      "walletCents": 9969,
      "openCostCents": 31,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "candidate-b",
          "side": "YES",
          "shares": 1,
          "costCents": 16
        },
        {
          "market": "other",
          "side": "YES",
          "shares": 1,
          "costCents": 15
        }
      ],
      "frozenShares": [],
      "market": "candidate-b",
      "status": "RESOLVED",
      "resolution": "NO"
    },
    {
      "op": "claim",
      "code": null,
      "availableCashCents": 10069,
      "frozenCashCents": 0,
      "walletCents": 10069,
      "openCostCents": 16,
      "realizedPnlCents": 85,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "candidate-b",
          "side": "YES",
          "shares": 1,
          "costCents": 16
        }
      ],
      "frozenShares": [],
      "creditCents": 100,
      "feeDeltaCents": 0
    },
    {
      "op": "claimReplay",
      "code": "CLAIM_REPLAY",
      "availableCashCents": 10069,
      "frozenCashCents": 0,
      "walletCents": 10069,
      "openCostCents": 16,
      "realizedPnlCents": 85,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "candidate-b",
          "side": "YES",
          "shares": 1,
          "costCents": 16
        }
      ],
      "frozenShares": [],
      "creditCents": 0
    },
    {
      "op": "claim",
      "code": null,
      "availableCashCents": 10069,
      "frozenCashCents": 0,
      "walletCents": 10069,
      "openCostCents": 0,
      "realizedPnlCents": 69,
      "cumulativeFeeCents": 1,
      "positions": [],
      "frozenShares": [],
      "creditCents": 0,
      "feeDeltaCents": 0
    }
  ]
}
```

## fx-04-deadline-inversion

截止日概率倒挂。6 月 30 日前的参考价高于 7 月 31 日前。画面标倒挂，不抬高后一个市场，也不拦下单。事件发生在 6 月 15 日，两个截止日都为真。

关系 `CUMULATIVE_DEADLINE`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": true,
    "unit": "COUNT",
    "timeZone": "Asia/Taipei",
    "sample": "EVENT_TIME",
    "start": "2027-06-15T10:00:00+08:00",
    "status": "FINAL",
    "points": [
      {
        "at": "2027-06-15T10:00:00+08:00",
        "value": 1
      }
    ],
    "delay": null
  },
  "monotonicitySkew": true
}
```

### skew-then-both-true

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| quoteBook | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| quoteBook | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 95.61 | 0.00 | 95.61 | 4.39 | 0.00 | 0.09 |
| status | OK | 95.61 | 0.00 | 95.61 | 4.39 | 0.00 | 0.09 |
| status | OK | 95.61 | 0.00 | 95.61 | 4.39 | 0.00 | 0.09 |
| status | OK | 95.61 | 0.00 | 95.61 | 4.39 | 0.00 | 0.09 |
| status | OK | 95.61 | 0.00 | 95.61 | 4.39 | 0.00 | 0.09 |
| claim | OK | 105.61 | 0.00 | 105.61 | 0.00 | 5.61 | 0.09 |

```fixture
{
  "id": "fx-04-deadline-inversion",
  "case": "skew-then-both-true",
  "relation": "CUMULATIVE_DEADLINE",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "quoteBook",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "market": "by-june",
      "quote": {
        "bestBid": "0.6000",
        "bestAsk": "0.6400",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.6200",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.6000",
            "size": 80
          }
        ],
        "asks": [
          {
            "price": "0.6400",
            "size": 80
          }
        ],
        "lastTrade": "0.6200"
      },
      "trigger": null
    },
    {
      "op": "quoteBook",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "market": "by-july",
      "quote": {
        "bestBid": "0.3900",
        "bestAsk": "0.4300",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4100",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3900",
            "size": 80
          }
        ],
        "asks": [
          {
            "price": "0.4300",
            "size": 80
          }
        ],
        "lastTrade": "0.4000"
      },
      "trigger": null
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9561,
      "frozenCashCents": 0,
      "walletCents": 9561,
      "openCostCents": 439,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 9,
      "positions": [
        {
          "market": "by-july",
          "side": "YES",
          "shares": 10,
          "costCents": 439
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.3900",
        "bestAsk": "0.4300",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4100",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3900",
            "size": 80
          }
        ],
        "asks": [
          {
            "price": "0.4300",
            "size": 80
          }
        ],
        "lastTrade": "0.4000"
      },
      "feeDeltaCents": 9,
      "filledShares": 10,
      "cancelledShares": 0,
      "limitCents": 43
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9561,
      "frozenCashCents": 0,
      "walletCents": 9561,
      "openCostCents": 439,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 9,
      "positions": [
        {
          "market": "by-july",
          "side": "YES",
          "shares": 10,
          "costCents": 439
        }
      ],
      "frozenShares": [],
      "market": "by-june",
      "status": "PROPOSED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9561,
      "frozenCashCents": 0,
      "walletCents": 9561,
      "openCostCents": 439,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 9,
      "positions": [
        {
          "market": "by-july",
          "side": "YES",
          "shares": 10,
          "costCents": 439
        }
      ],
      "frozenShares": [],
      "market": "by-june",
      "status": "RESOLVED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9561,
      "frozenCashCents": 0,
      "walletCents": 9561,
      "openCostCents": 439,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 9,
      "positions": [
        {
          "market": "by-july",
          "side": "YES",
          "shares": 10,
          "costCents": 439
        }
      ],
      "frozenShares": [],
      "market": "by-july",
      "status": "PROPOSED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9561,
      "frozenCashCents": 0,
      "walletCents": 9561,
      "openCostCents": 439,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 9,
      "positions": [
        {
          "market": "by-july",
          "side": "YES",
          "shares": 10,
          "costCents": 439
        }
      ],
      "frozenShares": [],
      "market": "by-july",
      "status": "RESOLVED",
      "resolution": "YES"
    },
    {
      "op": "claim",
      "code": null,
      "availableCashCents": 10561,
      "frozenCashCents": 0,
      "walletCents": 10561,
      "openCostCents": 0,
      "realizedPnlCents": 561,
      "cumulativeFeeCents": 9,
      "positions": [],
      "frozenShares": [],
      "creditCents": 1000,
      "feeDeltaCents": 0
    }
  ]
}
```

## fx-05-first-occurrence

首次发生落在一个桶。二月首次发生。一月、三月为否。三个桶互斥，不能同时为真。

关系 `FIRST_OCCURRENCE_BUCKET`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": true,
    "unit": "COUNT",
    "timeZone": "UTC",
    "sample": "FIRST_EVENT",
    "start": "2027-02-02T00:00:00Z",
    "status": "FINAL",
    "points": [
      {
        "at": "2027-02-02T00:00:00Z",
        "value": 1
      }
    ],
    "delay": null
  },
  "monotonicitySkew": false
}
```

### february

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 97.22 | 0.00 | 97.22 | 2.78 | 0.00 | 0.06 |
| status | OK | 97.22 | 0.00 | 97.22 | 2.78 | 0.00 | 0.06 |
| status | OK | 97.22 | 0.00 | 97.22 | 2.78 | 0.00 | 0.06 |
| status | OK | 97.22 | 0.00 | 97.22 | 2.78 | 0.00 | 0.06 |
| status | OK | 97.22 | 0.00 | 97.22 | 2.78 | 0.00 | 0.06 |
| status | OK | 97.22 | 0.00 | 97.22 | 2.78 | 0.00 | 0.06 |
| status | OK | 97.22 | 0.00 | 97.22 | 2.78 | 0.00 | 0.06 |
| claim | OK | 105.22 | 0.00 | 105.22 | 0.00 | 5.22 | 0.06 |

```fixture
{
  "id": "fx-05-first-occurrence",
  "case": "february",
  "relation": "FIRST_OCCURRENCE_BUCKET",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9722,
      "frozenCashCents": 0,
      "walletCents": 9722,
      "openCostCents": 278,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 6,
      "positions": [
        {
          "market": "feb",
          "side": "YES",
          "shares": 8,
          "costCents": 278
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.3200",
        "bestAsk": "0.3400",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.3300",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3200",
            "size": 20
          }
        ],
        "asks": [
          {
            "price": "0.3400",
            "size": 20
          }
        ],
        "lastTrade": "0.3300"
      },
      "feeDeltaCents": 6,
      "filledShares": 8,
      "cancelledShares": 0,
      "limitCents": 34
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9722,
      "frozenCashCents": 0,
      "walletCents": 9722,
      "openCostCents": 278,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 6,
      "positions": [
        {
          "market": "feb",
          "side": "YES",
          "shares": 8,
          "costCents": 278
        }
      ],
      "frozenShares": [],
      "market": "feb",
      "status": "PROPOSED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9722,
      "frozenCashCents": 0,
      "walletCents": 9722,
      "openCostCents": 278,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 6,
      "positions": [
        {
          "market": "feb",
          "side": "YES",
          "shares": 8,
          "costCents": 278
        }
      ],
      "frozenShares": [],
      "market": "feb",
      "status": "RESOLVED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9722,
      "frozenCashCents": 0,
      "walletCents": 9722,
      "openCostCents": 278,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 6,
      "positions": [
        {
          "market": "feb",
          "side": "YES",
          "shares": 8,
          "costCents": 278
        }
      ],
      "frozenShares": [],
      "market": "jan",
      "status": "PROPOSED",
      "resolution": "NO"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9722,
      "frozenCashCents": 0,
      "walletCents": 9722,
      "openCostCents": 278,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 6,
      "positions": [
        {
          "market": "feb",
          "side": "YES",
          "shares": 8,
          "costCents": 278
        }
      ],
      "frozenShares": [],
      "market": "jan",
      "status": "RESOLVED",
      "resolution": "NO"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9722,
      "frozenCashCents": 0,
      "walletCents": 9722,
      "openCostCents": 278,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 6,
      "positions": [
        {
          "market": "feb",
          "side": "YES",
          "shares": 8,
          "costCents": 278
        }
      ],
      "frozenShares": [],
      "market": "mar",
      "status": "PROPOSED",
      "resolution": "NO"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9722,
      "frozenCashCents": 0,
      "walletCents": 9722,
      "openCostCents": 278,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 6,
      "positions": [
        {
          "market": "feb",
          "side": "YES",
          "shares": 8,
          "costCents": 278
        }
      ],
      "frozenShares": [],
      "market": "mar",
      "status": "RESOLVED",
      "resolution": "NO"
    },
    {
      "op": "claim",
      "code": null,
      "availableCashCents": 10522,
      "frozenCashCents": 0,
      "walletCents": 10522,
      "openCostCents": 0,
      "realizedPnlCents": 522,
      "cumulativeFeeCents": 6,
      "positions": [],
      "frozenShares": [],
      "creditCents": 800,
      "feeDeltaCents": 0
    }
  ]
}
```

## fx-06-touch-and-close

触及与收盘用同一条合成路径。起点 100 美元。路径触及 112 后收在 105。触及门槛 110 为是，收盘门槛 110 为否。路径未完成时领取被 WAITING 挡住。

关系 `THRESHOLD_TOUCH_VS_CLOSE`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": true,
    "unit": "USD",
    "timeZone": "Asia/Taipei",
    "sample": "PATH",
    "start": 100,
    "status": "FINAL",
    "points": [
      {
        "at": "2027-03-20T01:00:00+08:00",
        "value": 100
      },
      {
        "at": "2027-03-20T01:20:00+08:00",
        "value": 112
      },
      {
        "at": "2027-03-20T02:00:00+08:00",
        "value": 105
      }
    ],
    "delay": "DELAYED",
    "rules": [
      {
        "market": "touch",
        "sample": "ANY_RECORDED",
        "comparison": "GTE",
        "boundary": 110,
        "expected": "YES"
      },
      {
        "market": "close",
        "sample": "CLOSE",
        "comparison": "GTE",
        "boundary": 110,
        "expected": "NO"
      }
    ]
  },
  "monotonicitySkew": false
}
```

### touch-yes-close-no

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 97.55 | 0.00 | 97.55 | 2.45 | 0.00 | 0.05 |
| buy | OK | 95.31 | 0.00 | 95.31 | 4.69 | 0.00 | 0.09 |
| wait | OK | 95.31 | 0.00 | 95.31 | 4.69 | 0.00 | 0.09 |
| claim | WAITING | 95.31 | 0.00 | 95.31 | 4.69 | 0.00 | 0.09 |
| wait | OK | 95.31 | 0.00 | 95.31 | 4.69 | 0.00 | 0.09 |
| status | OK | 95.31 | 0.00 | 95.31 | 4.69 | 0.00 | 0.09 |
| status | OK | 95.31 | 0.00 | 95.31 | 4.69 | 0.00 | 0.09 |
| status | OK | 95.31 | 0.00 | 95.31 | 4.69 | 0.00 | 0.09 |
| status | OK | 95.31 | 0.00 | 95.31 | 4.69 | 0.00 | 0.09 |
| claim | OK | 100.31 | 0.00 | 100.31 | 2.24 | 2.55 | 0.09 |
| claim | OK | 100.31 | 0.00 | 100.31 | 0.00 | 0.31 | 0.09 |

```fixture
{
  "id": "fx-06-touch-and-close",
  "case": "touch-yes-close-no",
  "relation": "THRESHOLD_TOUCH_VS_CLOSE",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9755,
      "frozenCashCents": 0,
      "walletCents": 9755,
      "openCostCents": 245,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 5,
      "positions": [
        {
          "market": "touch",
          "side": "YES",
          "shares": 5,
          "costCents": 245
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.4600",
        "bestAsk": "0.4800",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4700",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.4600",
            "size": 20
          }
        ],
        "asks": [
          {
            "price": "0.4800",
            "size": 20
          }
        ],
        "lastTrade": "0.4700"
      },
      "feeDeltaCents": 5,
      "filledShares": 5,
      "cancelledShares": 0,
      "limitCents": 48
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9531,
      "frozenCashCents": 0,
      "walletCents": 9531,
      "openCostCents": 469,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 9,
      "positions": [
        {
          "market": "touch",
          "side": "YES",
          "shares": 5,
          "costCents": 245
        },
        {
          "market": "close",
          "side": "YES",
          "shares": 5,
          "costCents": 224
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.4200",
        "bestAsk": "0.4400",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4300",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.4200",
            "size": 20
          }
        ],
        "asks": [
          {
            "price": "0.4400",
            "size": 20
          }
        ],
        "lastTrade": "0.4300"
      },
      "feeDeltaCents": 4,
      "filledShares": 5,
      "cancelledShares": 0,
      "limitCents": 44
    },
    {
      "op": "wait",
      "code": null,
      "availableCashCents": 9531,
      "frozenCashCents": 0,
      "walletCents": 9531,
      "openCostCents": 469,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 9,
      "positions": [
        {
          "market": "touch",
          "side": "YES",
          "shares": 5,
          "costCents": 245
        },
        {
          "market": "close",
          "side": "YES",
          "shares": 5,
          "costCents": 224
        }
      ],
      "frozenShares": []
    },
    {
      "op": "claim",
      "code": "WAITING",
      "availableCashCents": 9531,
      "frozenCashCents": 0,
      "walletCents": 9531,
      "openCostCents": 469,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 9,
      "positions": [
        {
          "market": "touch",
          "side": "YES",
          "shares": 5,
          "costCents": 245
        },
        {
          "market": "close",
          "side": "YES",
          "shares": 5,
          "costCents": 224
        }
      ],
      "frozenShares": []
    },
    {
      "op": "wait",
      "code": null,
      "availableCashCents": 9531,
      "frozenCashCents": 0,
      "walletCents": 9531,
      "openCostCents": 469,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 9,
      "positions": [
        {
          "market": "touch",
          "side": "YES",
          "shares": 5,
          "costCents": 245
        },
        {
          "market": "close",
          "side": "YES",
          "shares": 5,
          "costCents": 224
        }
      ],
      "frozenShares": []
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9531,
      "frozenCashCents": 0,
      "walletCents": 9531,
      "openCostCents": 469,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 9,
      "positions": [
        {
          "market": "touch",
          "side": "YES",
          "shares": 5,
          "costCents": 245
        },
        {
          "market": "close",
          "side": "YES",
          "shares": 5,
          "costCents": 224
        }
      ],
      "frozenShares": [],
      "market": "touch",
      "status": "PROPOSED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9531,
      "frozenCashCents": 0,
      "walletCents": 9531,
      "openCostCents": 469,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 9,
      "positions": [
        {
          "market": "touch",
          "side": "YES",
          "shares": 5,
          "costCents": 245
        },
        {
          "market": "close",
          "side": "YES",
          "shares": 5,
          "costCents": 224
        }
      ],
      "frozenShares": [],
      "market": "touch",
      "status": "RESOLVED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9531,
      "frozenCashCents": 0,
      "walletCents": 9531,
      "openCostCents": 469,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 9,
      "positions": [
        {
          "market": "touch",
          "side": "YES",
          "shares": 5,
          "costCents": 245
        },
        {
          "market": "close",
          "side": "YES",
          "shares": 5,
          "costCents": 224
        }
      ],
      "frozenShares": [],
      "market": "close",
      "status": "PROPOSED",
      "resolution": "NO"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9531,
      "frozenCashCents": 0,
      "walletCents": 9531,
      "openCostCents": 469,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 9,
      "positions": [
        {
          "market": "touch",
          "side": "YES",
          "shares": 5,
          "costCents": 245
        },
        {
          "market": "close",
          "side": "YES",
          "shares": 5,
          "costCents": 224
        }
      ],
      "frozenShares": [],
      "market": "close",
      "status": "RESOLVED",
      "resolution": "NO"
    },
    {
      "op": "claim",
      "code": null,
      "availableCashCents": 10031,
      "frozenCashCents": 0,
      "walletCents": 10031,
      "openCostCents": 224,
      "realizedPnlCents": 255,
      "cumulativeFeeCents": 9,
      "positions": [
        {
          "market": "close",
          "side": "YES",
          "shares": 5,
          "costCents": 224
        }
      ],
      "frozenShares": [],
      "creditCents": 500,
      "feeDeltaCents": 0
    },
    {
      "op": "claim",
      "code": null,
      "availableCashCents": 10031,
      "frozenCashCents": 0,
      "walletCents": 10031,
      "openCostCents": 0,
      "realizedPnlCents": 31,
      "cumulativeFeeCents": 9,
      "positions": [],
      "frozenShares": [],
      "creditCents": 0,
      "feeDeltaCents": 0
    }
  ]
}
```

## fx-07-price-ranges

收盘 110 落在右端闭合的下一档。左闭右开。收盘 110 归入 [110,120)。低档为否。

关系 `MUTUALLY_EXCLUSIVE_EXHAUSTIVE`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": true,
    "unit": "USD",
    "timeZone": "Asia/Taipei",
    "sample": "CLOSE",
    "start": 100,
    "status": "FINAL",
    "points": [
      {
        "at": "2027-03-20T01:00:00+08:00",
        "value": 100
      },
      {
        "at": "2027-03-20T02:00:00+08:00",
        "value": 110
      }
    ],
    "delay": null,
    "buckets": [
      {
        "id": "range-low",
        "bounds": "[100,110)"
      },
      {
        "id": "range-mid",
        "bounds": "[110,120)"
      },
      {
        "id": "range-high",
        "bounds": "[120,inf)"
      }
    ]
  },
  "monotonicitySkew": false
}
```

### upper-bound

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 98.98 | 0.00 | 98.98 | 1.02 | 0.00 | 0.02 |
| buy | OK | 96.86 | 0.00 | 96.86 | 3.14 | 0.00 | 0.06 |
| status | OK | 96.86 | 0.00 | 96.86 | 3.14 | 0.00 | 0.06 |
| status | OK | 96.86 | 0.00 | 96.86 | 3.14 | 0.00 | 0.06 |
| status | OK | 96.86 | 0.00 | 96.86 | 3.14 | 0.00 | 0.06 |
| status | OK | 96.86 | 0.00 | 96.86 | 3.14 | 0.00 | 0.06 |
| status | OK | 96.86 | 0.00 | 96.86 | 3.14 | 0.00 | 0.06 |
| status | OK | 96.86 | 0.00 | 96.86 | 3.14 | 0.00 | 0.06 |
| claim | OK | 100.86 | 0.00 | 100.86 | 1.02 | 1.88 | 0.06 |
| claim | OK | 100.86 | 0.00 | 100.86 | 0.00 | 0.86 | 0.06 |

```fixture
{
  "id": "fx-07-price-ranges",
  "case": "upper-bound",
  "relation": "MUTUALLY_EXCLUSIVE_EXHAUSTIVE",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9898,
      "frozenCashCents": 0,
      "walletCents": 9898,
      "openCostCents": 102,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 2,
      "positions": [
        {
          "market": "range-low",
          "side": "YES",
          "shares": 4,
          "costCents": 102
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.2300",
        "bestAsk": "0.2500",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.2400",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.2300",
            "size": 10
          }
        ],
        "asks": [
          {
            "price": "0.2500",
            "size": 10
          }
        ],
        "lastTrade": "0.2400"
      },
      "feeDeltaCents": 2,
      "filledShares": 4,
      "cancelledShares": 0,
      "limitCents": 25
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9686,
      "frozenCashCents": 0,
      "walletCents": 9686,
      "openCostCents": 314,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 6,
      "positions": [
        {
          "market": "range-low",
          "side": "YES",
          "shares": 4,
          "costCents": 102
        },
        {
          "market": "range-mid",
          "side": "YES",
          "shares": 4,
          "costCents": 212
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.5000",
        "bestAsk": "0.5200",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.5100",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.5000",
            "size": 10
          }
        ],
        "asks": [
          {
            "price": "0.5200",
            "size": 10
          }
        ],
        "lastTrade": "0.5100"
      },
      "feeDeltaCents": 4,
      "filledShares": 4,
      "cancelledShares": 0,
      "limitCents": 52
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9686,
      "frozenCashCents": 0,
      "walletCents": 9686,
      "openCostCents": 314,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 6,
      "positions": [
        {
          "market": "range-low",
          "side": "YES",
          "shares": 4,
          "costCents": 102
        },
        {
          "market": "range-mid",
          "side": "YES",
          "shares": 4,
          "costCents": 212
        }
      ],
      "frozenShares": [],
      "market": "range-mid",
      "status": "PROPOSED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9686,
      "frozenCashCents": 0,
      "walletCents": 9686,
      "openCostCents": 314,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 6,
      "positions": [
        {
          "market": "range-low",
          "side": "YES",
          "shares": 4,
          "costCents": 102
        },
        {
          "market": "range-mid",
          "side": "YES",
          "shares": 4,
          "costCents": 212
        }
      ],
      "frozenShares": [],
      "market": "range-mid",
      "status": "RESOLVED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9686,
      "frozenCashCents": 0,
      "walletCents": 9686,
      "openCostCents": 314,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 6,
      "positions": [
        {
          "market": "range-low",
          "side": "YES",
          "shares": 4,
          "costCents": 102
        },
        {
          "market": "range-mid",
          "side": "YES",
          "shares": 4,
          "costCents": 212
        }
      ],
      "frozenShares": [],
      "market": "range-low",
      "status": "PROPOSED",
      "resolution": "NO"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9686,
      "frozenCashCents": 0,
      "walletCents": 9686,
      "openCostCents": 314,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 6,
      "positions": [
        {
          "market": "range-low",
          "side": "YES",
          "shares": 4,
          "costCents": 102
        },
        {
          "market": "range-mid",
          "side": "YES",
          "shares": 4,
          "costCents": 212
        }
      ],
      "frozenShares": [],
      "market": "range-low",
      "status": "RESOLVED",
      "resolution": "NO"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9686,
      "frozenCashCents": 0,
      "walletCents": 9686,
      "openCostCents": 314,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 6,
      "positions": [
        {
          "market": "range-low",
          "side": "YES",
          "shares": 4,
          "costCents": 102
        },
        {
          "market": "range-mid",
          "side": "YES",
          "shares": 4,
          "costCents": 212
        }
      ],
      "frozenShares": [],
      "market": "range-high",
      "status": "PROPOSED",
      "resolution": "NO"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9686,
      "frozenCashCents": 0,
      "walletCents": 9686,
      "openCostCents": 314,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 6,
      "positions": [
        {
          "market": "range-low",
          "side": "YES",
          "shares": 4,
          "costCents": 102
        },
        {
          "market": "range-mid",
          "side": "YES",
          "shares": 4,
          "costCents": 212
        }
      ],
      "frozenShares": [],
      "market": "range-high",
      "status": "RESOLVED",
      "resolution": "NO"
    },
    {
      "op": "claim",
      "code": null,
      "availableCashCents": 10086,
      "frozenCashCents": 0,
      "walletCents": 10086,
      "openCostCents": 102,
      "realizedPnlCents": 188,
      "cumulativeFeeCents": 6,
      "positions": [
        {
          "market": "range-low",
          "side": "YES",
          "shares": 4,
          "costCents": 102
        }
      ],
      "frozenShares": [],
      "creditCents": 400,
      "feeDeltaCents": 0
    },
    {
      "op": "claim",
      "code": null,
      "availableCashCents": 10086,
      "frozenCashCents": 0,
      "walletCents": 10086,
      "openCostCents": 0,
      "realizedPnlCents": 86,
      "cumulativeFeeCents": 6,
      "positions": [],
      "frozenShares": [],
      "creditCents": 0,
      "feeDeltaCents": 0
    }
  ]
}
```

## fx-08-rate-buckets

利率 -25 基点落桶。参考线是 0 基点。观测值 -25。只结算被点名的那一档。

关系 `ORDERED_DISCRETE_BUCKET`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": true,
    "unit": "BASIS_POINTS",
    "timeZone": "America/New_York",
    "sample": "CLOSE",
    "start": 0,
    "status": "FINAL",
    "points": [
      {
        "at": "2027-04-01T14:00:00-04:00",
        "value": 0
      },
      {
        "at": "2027-04-01T14:30:00-04:00",
        "value": -25
      }
    ],
    "delay": null,
    "referenceLine": 0,
    "buckets": [
      {
        "id": "bp-50",
        "value": -50
      },
      {
        "id": "bp-25",
        "value": -25
      },
      {
        "id": "bp-0",
        "value": 0
      }
    ]
  },
  "monotonicitySkew": false
}
```

### minus-25

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 96.27 | 0.00 | 96.27 | 3.73 | 0.00 | 0.07 |
| status | OK | 96.27 | 0.00 | 96.27 | 3.73 | 0.00 | 0.07 |
| status | OK | 96.27 | 0.00 | 96.27 | 3.73 | 0.00 | 0.07 |
| status | OK | 96.27 | 0.00 | 96.27 | 3.73 | 0.00 | 0.07 |
| status | OK | 96.27 | 0.00 | 96.27 | 3.73 | 0.00 | 0.07 |
| status | OK | 96.27 | 0.00 | 96.27 | 3.73 | 0.00 | 0.07 |
| status | OK | 96.27 | 0.00 | 96.27 | 3.73 | 0.00 | 0.07 |
| claim | OK | 102.27 | 0.00 | 102.27 | 0.00 | 2.27 | 0.07 |

```fixture
{
  "id": "fx-08-rate-buckets",
  "case": "minus-25",
  "relation": "ORDERED_DISCRETE_BUCKET",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9627,
      "frozenCashCents": 0,
      "walletCents": 9627,
      "openCostCents": 373,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 7,
      "positions": [
        {
          "market": "bp-25",
          "side": "YES",
          "shares": 6,
          "costCents": 373
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.5900",
        "bestAsk": "0.6100",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.6000",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.5900",
            "size": 10
          }
        ],
        "asks": [
          {
            "price": "0.6100",
            "size": 10
          }
        ],
        "lastTrade": "0.6000"
      },
      "feeDeltaCents": 7,
      "filledShares": 6,
      "cancelledShares": 0,
      "limitCents": 61
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9627,
      "frozenCashCents": 0,
      "walletCents": 9627,
      "openCostCents": 373,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 7,
      "positions": [
        {
          "market": "bp-25",
          "side": "YES",
          "shares": 6,
          "costCents": 373
        }
      ],
      "frozenShares": [],
      "market": "bp-25",
      "status": "PROPOSED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9627,
      "frozenCashCents": 0,
      "walletCents": 9627,
      "openCostCents": 373,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 7,
      "positions": [
        {
          "market": "bp-25",
          "side": "YES",
          "shares": 6,
          "costCents": 373
        }
      ],
      "frozenShares": [],
      "market": "bp-25",
      "status": "RESOLVED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9627,
      "frozenCashCents": 0,
      "walletCents": 9627,
      "openCostCents": 373,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 7,
      "positions": [
        {
          "market": "bp-25",
          "side": "YES",
          "shares": 6,
          "costCents": 373
        }
      ],
      "frozenShares": [],
      "market": "bp-50",
      "status": "PROPOSED",
      "resolution": "NO"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9627,
      "frozenCashCents": 0,
      "walletCents": 9627,
      "openCostCents": 373,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 7,
      "positions": [
        {
          "market": "bp-25",
          "side": "YES",
          "shares": 6,
          "costCents": 373
        }
      ],
      "frozenShares": [],
      "market": "bp-50",
      "status": "RESOLVED",
      "resolution": "NO"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9627,
      "frozenCashCents": 0,
      "walletCents": 9627,
      "openCostCents": 373,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 7,
      "positions": [
        {
          "market": "bp-25",
          "side": "YES",
          "shares": 6,
          "costCents": 373
        }
      ],
      "frozenShares": [],
      "market": "bp-0",
      "status": "PROPOSED",
      "resolution": "NO"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9627,
      "frozenCashCents": 0,
      "walletCents": 9627,
      "openCostCents": 373,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 7,
      "positions": [
        {
          "market": "bp-25",
          "side": "YES",
          "shares": 6,
          "costCents": 373
        }
      ],
      "frozenShares": [],
      "market": "bp-0",
      "status": "RESOLVED",
      "resolution": "NO"
    },
    {
      "op": "claim",
      "code": null,
      "availableCashCents": 10227,
      "frozenCashCents": 0,
      "walletCents": 10227,
      "openCostCents": 0,
      "realizedPnlCents": 227,
      "cumulativeFeeCents": 7,
      "positions": [],
      "frozenShares": [],
      "creditCents": 600,
      "feeDeltaCents": 0
    }
  ]
}
```

## fx-09-temperature-empty

气温没有观测。没有点数，也不补一个气温。不能结算，不能领取。

关系 `ORDERED_DISCRETE_BUCKET`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": false,
    "unit": "CELSIUS",
    "timeZone": "Asia/Taipei",
    "sample": "CLOSE",
    "start": null,
    "status": "NO_OBSERVATION",
    "points": [],
    "delay": null
  },
  "monotonicitySkew": false
}
```

### empty

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| noop | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| claim | NOT_SETTLED | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |

```fixture
{
  "id": "fx-09-temperature-empty",
  "case": "empty",
  "relation": "ORDERED_DISCRETE_BUCKET",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "noop",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "claim",
      "code": "NOT_SETTLED",
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    }
  ]
}
```

## fx-10-mention-count

提及次数走到 5。计数阶梯用合成次数。5 次以上为是，其余为否。

关系 `ORDERED_DISCRETE_BUCKET`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": true,
    "unit": "COUNT",
    "timeZone": "UTC",
    "sample": "CUMULATIVE_COUNT",
    "start": 0,
    "status": "FINAL",
    "points": [
      {
        "at": "2027-05-01T15:00:00Z",
        "value": 0
      },
      {
        "at": "2027-05-01T15:20:00Z",
        "value": 2
      },
      {
        "at": "2027-05-01T16:00:00Z",
        "value": 5
      }
    ],
    "delay": null,
    "buckets": [
      {
        "id": "count-0",
        "bounds": "0"
      },
      {
        "id": "count-1-2",
        "bounds": "1..2"
      },
      {
        "id": "count-5-plus",
        "bounds": "5+"
      }
    ]
  },
  "monotonicitySkew": false
}
```

### five

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 98.11 | 0.00 | 98.11 | 1.89 | 0.00 | 0.04 |
| status | OK | 98.11 | 0.00 | 98.11 | 1.89 | 0.00 | 0.04 |
| status | OK | 98.11 | 0.00 | 98.11 | 1.89 | 0.00 | 0.04 |
| status | OK | 98.11 | 0.00 | 98.11 | 1.89 | 0.00 | 0.04 |
| status | OK | 98.11 | 0.00 | 98.11 | 1.89 | 0.00 | 0.04 |
| status | OK | 98.11 | 0.00 | 98.11 | 1.89 | 0.00 | 0.04 |
| status | OK | 98.11 | 0.00 | 98.11 | 1.89 | 0.00 | 0.04 |
| claim | OK | 103.11 | 0.00 | 103.11 | 0.00 | 3.11 | 0.04 |

```fixture
{
  "id": "fx-10-mention-count",
  "case": "five",
  "relation": "ORDERED_DISCRETE_BUCKET",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9811,
      "frozenCashCents": 0,
      "walletCents": 9811,
      "openCostCents": 189,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 4,
      "positions": [
        {
          "market": "count-5-plus",
          "side": "YES",
          "shares": 5,
          "costCents": 189
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.3500",
        "bestAsk": "0.3700",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.3600",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3500",
            "size": 10
          }
        ],
        "asks": [
          {
            "price": "0.3700",
            "size": 10
          }
        ],
        "lastTrade": "0.3600"
      },
      "feeDeltaCents": 4,
      "filledShares": 5,
      "cancelledShares": 0,
      "limitCents": 37
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9811,
      "frozenCashCents": 0,
      "walletCents": 9811,
      "openCostCents": 189,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 4,
      "positions": [
        {
          "market": "count-5-plus",
          "side": "YES",
          "shares": 5,
          "costCents": 189
        }
      ],
      "frozenShares": [],
      "market": "count-5-plus",
      "status": "PROPOSED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9811,
      "frozenCashCents": 0,
      "walletCents": 9811,
      "openCostCents": 189,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 4,
      "positions": [
        {
          "market": "count-5-plus",
          "side": "YES",
          "shares": 5,
          "costCents": 189
        }
      ],
      "frozenShares": [],
      "market": "count-5-plus",
      "status": "RESOLVED",
      "resolution": "YES"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9811,
      "frozenCashCents": 0,
      "walletCents": 9811,
      "openCostCents": 189,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 4,
      "positions": [
        {
          "market": "count-5-plus",
          "side": "YES",
          "shares": 5,
          "costCents": 189
        }
      ],
      "frozenShares": [],
      "market": "count-0",
      "status": "PROPOSED",
      "resolution": "NO"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9811,
      "frozenCashCents": 0,
      "walletCents": 9811,
      "openCostCents": 189,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 4,
      "positions": [
        {
          "market": "count-5-plus",
          "side": "YES",
          "shares": 5,
          "costCents": 189
        }
      ],
      "frozenShares": [],
      "market": "count-0",
      "status": "RESOLVED",
      "resolution": "NO"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9811,
      "frozenCashCents": 0,
      "walletCents": 9811,
      "openCostCents": 189,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 4,
      "positions": [
        {
          "market": "count-5-plus",
          "side": "YES",
          "shares": 5,
          "costCents": 189
        }
      ],
      "frozenShares": [],
      "market": "count-1-2",
      "status": "PROPOSED",
      "resolution": "NO"
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9811,
      "frozenCashCents": 0,
      "walletCents": 9811,
      "openCostCents": 189,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 4,
      "positions": [
        {
          "market": "count-5-plus",
          "side": "YES",
          "shares": 5,
          "costCents": 189
        }
      ],
      "frozenShares": [],
      "market": "count-1-2",
      "status": "RESOLVED",
      "resolution": "NO"
    },
    {
      "op": "claim",
      "code": null,
      "availableCashCents": 10311,
      "frozenCashCents": 0,
      "walletCents": 10311,
      "openCostCents": 0,
      "realizedPnlCents": 311,
      "cumulativeFeeCents": 4,
      "positions": [],
      "frozenShares": [],
      "creditCents": 500,
      "feeDeltaCents": 0
    }
  ]
}
```

## fx-11-sports-open-lock

体育标识未确认，延迟和停赛锁新单。moneyline 在 06 里是 OPEN。可以看二元报价。合成比分和球员点数不能拿来结算。DELAYED 与 SUSPENDED 拒绝新单，已冻结的 GTC 保持冻结。

关系 `PARAMETRIC_SPORTS`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": false,
    "unit": "POINTS",
    "timeZone": "America/New_York",
    "sample": "SCORE",
    "start": null,
    "status": "DELAYED",
    "points": [
      {
        "at": "2027-06-01T20:00:00-04:00",
        "value": 102
      },
      {
        "at": "2027-06-01T20:00:00-04:00",
        "away": 99
      }
    ],
    "delay": null,
    "sports": {
      "upstreamId": "moneyline",
      "registryStatus": "OPEN",
      "degradation": "BASIC_BINARY_QUOTE",
      "scoreSettlementInput": false,
      "player": {
        "id": "demo-player-9",
        "metric": "points",
        "value": 18,
        "line": 20,
        "isSynthetic": true,
        "settlementInput": false
      }
    }
  },
  "monotonicitySkew": false
}
```

### lock

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 97.95 | 2.05 | 100.00 | 0.00 | 0.00 | 0.00 |
| gate | OK | 97.95 | 2.05 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | DELAYED | 97.95 | 2.05 | 100.00 | 0.00 | 0.00 | 0.00 |
| gate | OK | 97.95 | 2.05 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | SUSPENDED | 97.95 | 2.05 | 100.00 | 0.00 | 0.00 | 0.00 |

```fixture
{
  "id": "fx-11-sports-open-lock",
  "case": "lock",
  "relation": "PARAMETRIC_SPORTS",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9795,
      "frozenCashCents": 205,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.3800",
        "bestAsk": "0.4800",
        "spread": "0.1000",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4300",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3800",
            "size": 20
          }
        ],
        "asks": [
          {
            "price": "0.4800",
            "size": 20
          }
        ],
        "lastTrade": "0.4400"
      },
      "feeDeltaCents": 0,
      "filledShares": 0,
      "cancelledShares": 0,
      "limitCents": 40
    },
    {
      "op": "gate",
      "code": null,
      "availableCashCents": 9795,
      "frozenCashCents": 205,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "gate": "DELAYED"
    },
    {
      "op": "buy",
      "code": "DELAYED",
      "availableCashCents": 9795,
      "frozenCashCents": 205,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.3800",
        "bestAsk": "0.4800",
        "spread": "0.1000",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4300",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3800",
            "size": 20
          }
        ],
        "asks": [
          {
            "price": "0.4800",
            "size": 20
          }
        ],
        "lastTrade": "0.4400"
      }
    },
    {
      "op": "gate",
      "code": null,
      "availableCashCents": 9795,
      "frozenCashCents": 205,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "gate": "SUSPENDED"
    },
    {
      "op": "buy",
      "code": "SUSPENDED",
      "availableCashCents": 9795,
      "frozenCashCents": 205,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.3800",
        "bestAsk": "0.4800",
        "spread": "0.1000",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4300",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3800",
            "size": 20
          }
        ],
        "asks": [
          {
            "price": "0.4800",
            "size": 20
          }
        ],
        "lastTrade": "0.4400"
      }
    }
  ]
}
```

## fx-12-combo-half-leg

三腿询价，一条腿 50/50。参考概率 0.60、0.50、0.40，乘积 0.12。RFQ 成交价 0.18，二者必须不同。Demo 倒计时 15 秒，到期时刻不能接受。官方接受窗口仍是 10 秒，这里不把 15 秒写成官方参数。结算时 50/50 腿按 0.50 乘入每套派彩。这是 Demo 合同，公开的 Combo 页没有给这条公式。

关系 `INDEPENDENT`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": false,
    "unit": null,
    "timeZone": "UTC",
    "sample": null,
    "start": null,
    "status": "NO_UNDERLYING",
    "points": [],
    "delay": null
  },
  "monotonicitySkew": false
}
```

### half

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| comboReject | COMBO_LEG_CONFLICT | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| quote | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| accept | QUOTE_EXPIRED | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| quote | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| accept | OK | 98.16 | 0.00 | 98.16 | 1.84 | 0.00 | 0.04 |
| comboClaim | OK | 103.16 | 0.00 | 103.16 | 0.00 | 3.16 | 0.04 |
| comboReplay | CLAIM_REPLAY | 103.16 | 0.00 | 103.16 | 0.00 | 3.16 | 0.04 |

```fixture
{
  "id": "fx-12-combo-half-leg",
  "case": "half",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "comboReject",
      "code": "COMBO_LEG_CONFLICT",
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "legs": [
        {
          "market": "match-1",
          "outcome": "home"
        },
        {
          "market": "match-1",
          "outcome": "away"
        }
      ]
    },
    {
      "op": "quote",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "quoteId": "q-expire",
      "executablePriceCents": 18,
      "product": 0.12,
      "sets": 10,
      "legRefCents": [
        60,
        50,
        40
      ],
      "atMs": 0,
      "ttlMs": 15000,
      "expiresAtMs": 15000
    },
    {
      "op": "accept",
      "code": "QUOTE_EXPIRED",
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "quoteId": "q-expire",
      "atMs": 15000
    },
    {
      "op": "quote",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "quoteId": "q-ok",
      "executablePriceCents": 18,
      "product": 0.12,
      "sets": 10,
      "legRefCents": [
        60,
        50,
        40
      ],
      "atMs": 20000,
      "ttlMs": 15000,
      "expiresAtMs": 35000
    },
    {
      "op": "accept",
      "code": null,
      "availableCashCents": 9816,
      "frozenCashCents": 0,
      "walletCents": 9816,
      "openCostCents": 184,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 4,
      "positions": [],
      "frozenShares": [],
      "feeDeltaCents": 4,
      "quoteId": "q-ok",
      "atMs": 34999
    },
    {
      "op": "comboClaim",
      "code": null,
      "availableCashCents": 10316,
      "frozenCashCents": 0,
      "walletCents": 10316,
      "openCostCents": 0,
      "realizedPnlCents": 316,
      "cumulativeFeeCents": 4,
      "positions": [],
      "frozenShares": [],
      "creditCents": 500,
      "payoutPerSetCents": 50,
      "legPayouts": [
        1,
        0.5,
        1
      ],
      "voidLeg": null,
      "feeDeltaCents": 0
    },
    {
      "op": "comboReplay",
      "code": "CLAIM_REPLAY",
      "availableCashCents": 10316,
      "frozenCashCents": 0,
      "walletCents": 10316,
      "openCostCents": 0,
      "realizedPnlCents": 316,
      "cumulativeFeeCents": 4,
      "positions": [],
      "frozenShares": [],
      "creditCents": 0
    }
  ]
}
```

## fx-13-combo-void-leg

三腿里一条腿停赛作废。作废腿从乘积里拿掉，不按 0。其余两腿为 1 时，每套派彩 1。无报价时不能接受。

关系 `INDEPENDENT`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": false,
    "unit": null,
    "timeZone": "UTC",
    "sample": null,
    "start": null,
    "status": "SUSPENDED",
    "points": [],
    "delay": "SUSPENDED"
  },
  "monotonicitySkew": false
}
```

### void

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| comboReject | NO_QUOTE | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| quote | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| accept | OK | 98.16 | 0.00 | 98.16 | 1.84 | 0.00 | 0.04 |
| comboClaim | OK | 108.16 | 0.00 | 108.16 | 0.00 | 8.16 | 0.04 |
| comboReplay | CLAIM_REPLAY | 108.16 | 0.00 | 108.16 | 0.00 | 8.16 | 0.04 |

```fixture
{
  "id": "fx-13-combo-void-leg",
  "case": "void",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "comboReject",
      "code": "NO_QUOTE",
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "quote",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "quoteId": "q-void",
      "executablePriceCents": 18,
      "product": 0.12,
      "sets": 10,
      "legRefCents": [
        60,
        50,
        40
      ],
      "atMs": 0,
      "ttlMs": 15000,
      "expiresAtMs": 15000
    },
    {
      "op": "accept",
      "code": null,
      "availableCashCents": 9816,
      "frozenCashCents": 0,
      "walletCents": 9816,
      "openCostCents": 184,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 4,
      "positions": [],
      "frozenShares": [],
      "feeDeltaCents": 4,
      "quoteId": "q-void",
      "atMs": 1000
    },
    {
      "op": "comboClaim",
      "code": null,
      "availableCashCents": 10816,
      "frozenCashCents": 0,
      "walletCents": 10816,
      "openCostCents": 0,
      "realizedPnlCents": 816,
      "cumulativeFeeCents": 4,
      "positions": [],
      "frozenShares": [],
      "creditCents": 1000,
      "payoutPerSetCents": 100,
      "legPayouts": [
        1,
        "VOID_REMOVED",
        1
      ],
      "voidLeg": "leg-b",
      "feeDeltaCents": 0
    },
    {
      "op": "comboReplay",
      "code": "CLAIM_REPLAY",
      "availableCashCents": 10816,
      "frozenCashCents": 0,
      "walletCents": 10816,
      "openCostCents": 0,
      "realizedPnlCents": 816,
      "cumulativeFeeCents": 4,
      "positions": [],
      "frozenShares": [],
      "creditCents": 0
    }
  ]
}
```

## fx-14-fok-fak

FOK 与 FAK。FOK 深度不够则零成交、零冻结。FAK 吃到可得的数量并取消剩余。费用在成交时按买入费率 0.02 记一笔。

关系 `INDEPENDENT`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": false,
    "unit": null,
    "timeZone": "UTC",
    "sample": null,
    "start": null,
    "status": "NO_UNDERLYING",
    "points": [],
    "delay": null
  },
  "monotonicitySkew": false
}
```

### fok-reject

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | FOK_UNFILLED | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |

```fixture
{
  "id": "fx-14-fok-fak",
  "case": "fok-reject",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": "FOK_UNFILLED",
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.4800",
        "bestAsk": "0.5000",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4900",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.4800",
            "size": 10
          }
        ],
        "asks": [
          {
            "price": "0.5000",
            "size": 4
          }
        ],
        "lastTrade": "0.4900"
      }
    }
  ]
}
```

### fok-fill

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 95.10 | 0.00 | 95.10 | 4.90 | 0.00 | 0.10 |

```fixture
{
  "id": "fx-14-fok-fak",
  "case": "fok-fill",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9510,
      "frozenCashCents": 0,
      "walletCents": 9510,
      "openCostCents": 490,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 10,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 10,
          "costCents": 490
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.4400",
        "bestAsk": "0.4500",
        "spread": "0.0100",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4450",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.4400",
            "size": 10
          }
        ],
        "asks": [
          {
            "price": "0.4500",
            "size": 4
          },
          {
            "price": "0.5000",
            "size": 6
          }
        ],
        "lastTrade": "0.4400"
      },
      "feeDeltaCents": 10,
      "filledShares": 10,
      "cancelledShares": 0,
      "limitCents": 50
    }
  ]
}
```

### fak-partial

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 97.96 | 0.00 | 97.96 | 2.04 | 0.00 | 0.04 |

```fixture
{
  "id": "fx-14-fok-fak",
  "case": "fak-partial",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9796,
      "frozenCashCents": 0,
      "walletCents": 9796,
      "openCostCents": 204,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 4,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 4,
          "costCents": 204
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.4800",
        "bestAsk": "0.5000",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4900",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.4800",
            "size": 10
          }
        ],
        "asks": [
          {
            "price": "0.5000",
            "size": 4
          }
        ],
        "lastTrade": "0.4900"
      },
      "feeDeltaCents": 4,
      "filledShares": 4,
      "cancelledShares": 6,
      "limitCents": 50
    }
  ]
}
```

## fx-15-resting-and-post-only

GTC、GTD 缓冲与 Post-Only。GTC 按限价冻结买入应付额，部分成交后按剩余股数重算冻结，取消时退回。GTD 声明到期须晚于现在至少 180 秒，实际到期再早 60 秒。mocks/lifecycle.ts 目前直接比较声明时间，还没有这两条。Post-Only 在买价等于最优卖价时拒绝。Post-Only 不能搭配 FOK。

关系 `INDEPENDENT`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": false,
    "unit": null,
    "timeZone": "UTC",
    "sample": null,
    "start": null,
    "status": "NO_UNDERLYING",
    "points": [],
    "delay": null
  },
  "monotonicitySkew": false
}
```

### gtc-partial-cancel

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 94.89 | 5.11 | 100.00 | 0.00 | 0.00 | 0.00 |
| match | OK | 94.97 | 3.07 | 98.04 | 1.96 | 0.00 | 0.04 |
| cancel | OK | 98.04 | 0.00 | 98.04 | 1.96 | 0.00 | 0.04 |

```fixture
{
  "id": "fx-15-resting-and-post-only",
  "case": "gtc-partial-cancel",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9489,
      "frozenCashCents": 511,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.4000",
        "bestAsk": "0.6000",
        "spread": "0.2000",
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE",
        "reference": "0.4500",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.4000",
            "size": 10
          }
        ],
        "asks": [
          {
            "price": "0.6000",
            "size": 10
          }
        ],
        "lastTrade": "0.4500"
      },
      "feeDeltaCents": 0,
      "filledShares": 0,
      "cancelledShares": 0,
      "limitCents": 50
    },
    {
      "op": "match",
      "code": null,
      "availableCashCents": 9497,
      "frozenCashCents": 307,
      "walletCents": 9804,
      "openCostCents": 196,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 4,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 4,
          "costCents": 196
        }
      ],
      "frozenShares": [],
      "feeDeltaCents": 4,
      "filledShares": 4,
      "quote": {
        "bestBid": "0.4000",
        "bestAsk": "0.4800",
        "spread": "0.0800",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4400",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.4000",
            "size": 10
          }
        ],
        "asks": [
          {
            "price": "0.4800",
            "size": 4
          }
        ],
        "lastTrade": "0.4700"
      }
    },
    {
      "op": "cancel",
      "code": null,
      "availableCashCents": 9804,
      "frozenCashCents": 0,
      "walletCents": 9804,
      "openCostCents": 196,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 4,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 4,
          "costCents": 196
        }
      ],
      "frozenShares": []
    }
  ]
}
```

### gtd-too-soon

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | GTD_TOO_SOON | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |

```fixture
{
  "id": "fx-15-resting-and-post-only",
  "case": "gtd-too-soon",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": "GTD_TOO_SOON",
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.3000",
        "bestAsk": "0.5000",
        "spread": "0.2000",
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE",
        "reference": "0.3500",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3000",
            "size": 5
          }
        ],
        "asks": [
          {
            "price": "0.5000",
            "size": 5
          }
        ],
        "lastTrade": "0.3500"
      }
    }
  ]
}
```

### gtd-sell-expire

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| split | OK | 90.00 | 0.00 | 90.00 | 10.00 | 0.00 | 0.00 |
| sell | OK | 91.19 | 0.00 | 91.19 | 9.00 | 0.19 | 0.01 |
| expire | OK | 91.19 | 0.00 | 91.19 | 9.00 | 0.19 | 0.01 |

```fixture
{
  "id": "fx-15-resting-and-post-only",
  "case": "gtd-sell-expire",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "split",
      "code": null,
      "availableCashCents": 9000,
      "frozenCashCents": 0,
      "walletCents": 9000,
      "openCostCents": 1000,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 10,
          "costCents": 500
        },
        {
          "market": "book",
          "side": "NO",
          "shares": 10,
          "costCents": 500
        }
      ],
      "frozenShares": [],
      "feeDeltaCents": 0
    },
    {
      "op": "sell",
      "code": null,
      "availableCashCents": 9119,
      "frozenCashCents": 0,
      "walletCents": 9119,
      "openCostCents": 900,
      "realizedPnlCents": 19,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 8,
          "costCents": 400
        },
        {
          "market": "book",
          "side": "NO",
          "shares": 10,
          "costCents": 500
        }
      ],
      "frozenShares": [
        {
          "market": "book",
          "side": "YES",
          "shares": 5
        }
      ],
      "quote": {
        "bestBid": "0.6000",
        "bestAsk": "0.7000",
        "spread": "0.1000",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.6500",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.6000",
            "size": 2
          },
          {
            "price": "0.5800",
            "size": 10
          }
        ],
        "asks": [
          {
            "price": "0.7000",
            "size": 10
          }
        ],
        "lastTrade": "0.6100"
      },
      "feeDeltaCents": 1,
      "filledShares": 2,
      "cancelledShares": 0,
      "limitCents": 60
    },
    {
      "op": "expire",
      "code": null,
      "availableCashCents": 9119,
      "frozenCashCents": 0,
      "walletCents": 9119,
      "openCostCents": 900,
      "realizedPnlCents": 19,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 8,
          "costCents": 400
        },
        {
          "market": "book",
          "side": "NO",
          "shares": 10,
          "costCents": 500
        }
      ],
      "frozenShares": []
    }
  ]
}
```

### post-only-equal-ask

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | POST_ONLY_CROSS | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |

```fixture
{
  "id": "fx-15-resting-and-post-only",
  "case": "post-only-equal-ask",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": "POST_ONLY_CROSS",
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.4000",
        "bestAsk": "0.4200",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4100",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.4000",
            "size": 10
          }
        ],
        "asks": [
          {
            "price": "0.4200",
            "size": 10
          }
        ],
        "lastTrade": "0.4100"
      }
    }
  ]
}
```

### post-only-rest

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 97.90 | 2.10 | 100.00 | 0.00 | 0.00 | 0.00 |

```fixture
{
  "id": "fx-15-resting-and-post-only",
  "case": "post-only-rest",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9790,
      "frozenCashCents": 210,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.4000",
        "bestAsk": "0.4200",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4100",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.4000",
            "size": 10
          }
        ],
        "asks": [
          {
            "price": "0.4200",
            "size": 10
          }
        ],
        "lastTrade": "0.4100"
      },
      "feeDeltaCents": 0,
      "filledShares": 0,
      "cancelledShares": 0,
      "limitCents": 41
    }
  ]
}
```

### post-only-fok

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | INVALID_REQUEST | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |

```fixture
{
  "id": "fx-15-resting-and-post-only",
  "case": "post-only-fok",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": "INVALID_REQUEST",
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.3900",
        "bestAsk": "0.5000",
        "spread": "0.1100",
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE",
        "reference": "0.4000",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3900",
            "size": 5
          }
        ],
        "asks": [
          {
            "price": "0.5000",
            "size": 5
          }
        ],
        "lastTrade": "0.4000"
      }
    }
  ]
}
```

## fx-16-positions-claim

拆合、卖出、争议与 50/50。拆分与合并手续费为 0。Yes 成本取抵押的 floor，No 取 ceil。暂停、提议、争议时不能领取。本案例允许 HALF，两侧各付 0.50。同一领取键再点一次，入账为 0。

关系 `INDEPENDENT`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": false,
    "unit": null,
    "timeZone": "UTC",
    "sample": null,
    "start": null,
    "status": "NO_UNDERLYING",
    "points": [],
    "delay": null
  },
  "monotonicitySkew": false
}
```

### dispute-half

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| split | OK | 90.00 | 0.00 | 90.00 | 10.00 | 0.00 | 0.00 |
| merge | OK | 94.00 | 0.00 | 94.00 | 6.00 | 0.00 | 0.00 |
| sell | OK | 95.19 | 0.00 | 95.19 | 5.00 | 0.19 | 0.01 |
| status | OK | 95.19 | 0.00 | 95.19 | 5.00 | 0.19 | 0.01 |
| claim | NOT_SETTLED | 95.19 | 0.00 | 95.19 | 5.00 | 0.19 | 0.01 |
| status | OK | 95.19 | 0.00 | 95.19 | 5.00 | 0.19 | 0.01 |
| claim | NOT_SETTLED | 95.19 | 0.00 | 95.19 | 5.00 | 0.19 | 0.01 |
| status | OK | 95.19 | 0.00 | 95.19 | 5.00 | 0.19 | 0.01 |
| claim | NOT_SETTLED | 95.19 | 0.00 | 95.19 | 5.00 | 0.19 | 0.01 |
| status | OK | 95.19 | 0.00 | 95.19 | 5.00 | 0.19 | 0.01 |
| claim | OK | 97.19 | 0.00 | 97.19 | 3.00 | 0.19 | 0.01 |
| claim | OK | 100.19 | 0.00 | 100.19 | 0.00 | 0.19 | 0.01 |
| claimReplay | CLAIM_REPLAY | 100.19 | 0.00 | 100.19 | 0.00 | 0.19 | 0.01 |

```fixture
{
  "id": "fx-16-positions-claim",
  "case": "dispute-half",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "split",
      "code": null,
      "availableCashCents": 9000,
      "frozenCashCents": 0,
      "walletCents": 9000,
      "openCostCents": 1000,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 10,
          "costCents": 500
        },
        {
          "market": "book",
          "side": "NO",
          "shares": 10,
          "costCents": 500
        }
      ],
      "frozenShares": [],
      "feeDeltaCents": 0
    },
    {
      "op": "merge",
      "code": null,
      "availableCashCents": 9400,
      "frozenCashCents": 0,
      "walletCents": 9400,
      "openCostCents": 600,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 6,
          "costCents": 300
        },
        {
          "market": "book",
          "side": "NO",
          "shares": 6,
          "costCents": 300
        }
      ],
      "frozenShares": [],
      "feeDeltaCents": 0
    },
    {
      "op": "sell",
      "code": null,
      "availableCashCents": 9519,
      "frozenCashCents": 0,
      "walletCents": 9519,
      "openCostCents": 500,
      "realizedPnlCents": 19,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 4,
          "costCents": 200
        },
        {
          "market": "book",
          "side": "NO",
          "shares": 6,
          "costCents": 300
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.6000",
        "bestAsk": "0.7000",
        "spread": "0.1000",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.6500",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.6000",
            "size": 10
          }
        ],
        "asks": [
          {
            "price": "0.7000",
            "size": 10
          }
        ],
        "lastTrade": "0.6100"
      },
      "feeDeltaCents": 1,
      "filledShares": 2,
      "cancelledShares": 0,
      "limitCents": 60
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9519,
      "frozenCashCents": 0,
      "walletCents": 9519,
      "openCostCents": 500,
      "realizedPnlCents": 19,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 4,
          "costCents": 200
        },
        {
          "market": "book",
          "side": "NO",
          "shares": 6,
          "costCents": 300
        }
      ],
      "frozenShares": [],
      "market": "book",
      "status": "PAUSED",
      "resolution": null
    },
    {
      "op": "claim",
      "code": "NOT_SETTLED",
      "availableCashCents": 9519,
      "frozenCashCents": 0,
      "walletCents": 9519,
      "openCostCents": 500,
      "realizedPnlCents": 19,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 4,
          "costCents": 200
        },
        {
          "market": "book",
          "side": "NO",
          "shares": 6,
          "costCents": 300
        }
      ],
      "frozenShares": []
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9519,
      "frozenCashCents": 0,
      "walletCents": 9519,
      "openCostCents": 500,
      "realizedPnlCents": 19,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 4,
          "costCents": 200
        },
        {
          "market": "book",
          "side": "NO",
          "shares": 6,
          "costCents": 300
        }
      ],
      "frozenShares": [],
      "market": "book",
      "status": "PROPOSED",
      "resolution": "HALF"
    },
    {
      "op": "claim",
      "code": "NOT_SETTLED",
      "availableCashCents": 9519,
      "frozenCashCents": 0,
      "walletCents": 9519,
      "openCostCents": 500,
      "realizedPnlCents": 19,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 4,
          "costCents": 200
        },
        {
          "market": "book",
          "side": "NO",
          "shares": 6,
          "costCents": 300
        }
      ],
      "frozenShares": []
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9519,
      "frozenCashCents": 0,
      "walletCents": 9519,
      "openCostCents": 500,
      "realizedPnlCents": 19,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 4,
          "costCents": 200
        },
        {
          "market": "book",
          "side": "NO",
          "shares": 6,
          "costCents": 300
        }
      ],
      "frozenShares": [],
      "market": "book",
      "status": "DISPUTED",
      "resolution": null
    },
    {
      "op": "claim",
      "code": "NOT_SETTLED",
      "availableCashCents": 9519,
      "frozenCashCents": 0,
      "walletCents": 9519,
      "openCostCents": 500,
      "realizedPnlCents": 19,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 4,
          "costCents": 200
        },
        {
          "market": "book",
          "side": "NO",
          "shares": 6,
          "costCents": 300
        }
      ],
      "frozenShares": []
    },
    {
      "op": "status",
      "code": null,
      "availableCashCents": 9519,
      "frozenCashCents": 0,
      "walletCents": 9519,
      "openCostCents": 500,
      "realizedPnlCents": 19,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 4,
          "costCents": 200
        },
        {
          "market": "book",
          "side": "NO",
          "shares": 6,
          "costCents": 300
        }
      ],
      "frozenShares": [],
      "market": "book",
      "status": "RESOLVED",
      "resolution": "HALF"
    },
    {
      "op": "claim",
      "code": null,
      "availableCashCents": 9719,
      "frozenCashCents": 0,
      "walletCents": 9719,
      "openCostCents": 300,
      "realizedPnlCents": 19,
      "cumulativeFeeCents": 1,
      "positions": [
        {
          "market": "book",
          "side": "NO",
          "shares": 6,
          "costCents": 300
        }
      ],
      "frozenShares": [],
      "creditCents": 200,
      "feeDeltaCents": 0
    },
    {
      "op": "claim",
      "code": null,
      "availableCashCents": 10019,
      "frozenCashCents": 0,
      "walletCents": 10019,
      "openCostCents": 0,
      "realizedPnlCents": 19,
      "cumulativeFeeCents": 1,
      "positions": [],
      "frozenShares": [],
      "creditCents": 300,
      "feeDeltaCents": 0
    },
    {
      "op": "claimReplay",
      "code": "CLAIM_REPLAY",
      "availableCashCents": 10019,
      "frozenCashCents": 0,
      "walletCents": 10019,
      "openCostCents": 0,
      "realizedPnlCents": 19,
      "cumulativeFeeCents": 1,
      "positions": [],
      "frozenShares": [],
      "creditCents": 0
    }
  ]
}
```

### full-sell

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 94.90 | 0.00 | 94.90 | 5.10 | 0.00 | 0.10 |
| sell | OK | 100.84 | 0.00 | 100.84 | 0.00 | 0.84 | 0.16 |

```fixture
{
  "id": "fx-16-positions-claim",
  "case": "full-sell",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9490,
      "frozenCashCents": 0,
      "walletCents": 9490,
      "openCostCents": 510,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 10,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 10,
          "costCents": 510
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.4800",
        "bestAsk": "0.5000",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4900",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.4800",
            "size": 20
          }
        ],
        "asks": [
          {
            "price": "0.5000",
            "size": 20
          }
        ],
        "lastTrade": "0.4900"
      },
      "feeDeltaCents": 10,
      "filledShares": 10,
      "cancelledShares": 0,
      "limitCents": 50
    },
    {
      "op": "sell",
      "code": null,
      "availableCashCents": 10084,
      "frozenCashCents": 0,
      "walletCents": 10084,
      "openCostCents": 0,
      "realizedPnlCents": 84,
      "cumulativeFeeCents": 16,
      "positions": [],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.6000",
        "bestAsk": "0.7000",
        "spread": "0.1000",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.6500",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.6000",
            "size": 20
          }
        ],
        "asks": [
          {
            "price": "0.7000",
            "size": 10
          }
        ],
        "lastTrade": "0.6100"
      },
      "feeDeltaCents": 6,
      "filledShares": 10,
      "cancelledShares": 0,
      "limitCents": 60
    }
  ]
}
```

## fx-17-auto-tp-sl

止盈止损看买盘。触发价用 BestBid，不用中间价。止盈 0.70，止损 0.30。价差大于 0.10 时参考价另标 Wide Spread，触发仍看买盘。成交走 Cash Out 费率 0.01。持仓卖完后不再触发。

关系 `THRESHOLD_TOUCH_VS_CLOSE`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": false,
    "unit": "USD",
    "timeZone": "UTC",
    "sample": "BEST_BID",
    "start": null,
    "status": "LIVE",
    "points": [],
    "delay": null
  },
  "monotonicitySkew": false
}
```

### take-profit

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 95.82 | 0.00 | 95.82 | 4.18 | 0.00 | 0.08 |
| sell | OK | 102.95 | 0.00 | 102.95 | 0.00 | 2.95 | 0.15 |
| sell | NO_POSITION | 102.95 | 0.00 | 102.95 | 0.00 | 2.95 | 0.15 |

```fixture
{
  "id": "fx-17-auto-tp-sl",
  "case": "take-profit",
  "relation": "THRESHOLD_TOUCH_VS_CLOSE",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9582,
      "frozenCashCents": 0,
      "walletCents": 9582,
      "openCostCents": 418,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 8,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 10,
          "costCents": 418
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.3900",
        "bestAsk": "0.4100",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4000",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3900",
            "size": 100
          },
          {
            "price": "0.3800",
            "size": 80
          }
        ],
        "asks": [
          {
            "price": "0.4100",
            "size": 90
          },
          {
            "price": "0.4300",
            "size": 70
          }
        ],
        "lastTrade": "0.4000"
      },
      "feeDeltaCents": 8,
      "filledShares": 10,
      "cancelledShares": 0,
      "limitCents": 41
    },
    {
      "op": "sell",
      "code": null,
      "availableCashCents": 10295,
      "frozenCashCents": 0,
      "walletCents": 10295,
      "openCostCents": 0,
      "realizedPnlCents": 295,
      "cumulativeFeeCents": 15,
      "positions": [],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.7200",
        "bestAsk": "0.7400",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.7300",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.7200",
            "size": 20
          }
        ],
        "asks": [
          {
            "price": "0.7400",
            "size": 20
          }
        ],
        "lastTrade": "0.7300"
      },
      "feeDeltaCents": 7,
      "filledShares": 10,
      "cancelledShares": 0,
      "limitCents": 72
    },
    {
      "op": "sell",
      "code": "NO_POSITION",
      "availableCashCents": 10295,
      "frozenCashCents": 0,
      "walletCents": 10295,
      "openCostCents": 0,
      "realizedPnlCents": 295,
      "cumulativeFeeCents": 15,
      "positions": [],
      "frozenShares": []
    }
  ]
}
```

### stop-loss

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 95.82 | 0.00 | 95.82 | 4.18 | 0.00 | 0.08 |
| sell | OK | 98.59 | 0.00 | 98.59 | 0.00 | -1.41 | 0.11 |

```fixture
{
  "id": "fx-17-auto-tp-sl",
  "case": "stop-loss",
  "relation": "THRESHOLD_TOUCH_VS_CLOSE",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9582,
      "frozenCashCents": 0,
      "walletCents": 9582,
      "openCostCents": 418,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 8,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 10,
          "costCents": 418
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.3900",
        "bestAsk": "0.4100",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4000",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3900",
            "size": 100
          },
          {
            "price": "0.3800",
            "size": 80
          }
        ],
        "asks": [
          {
            "price": "0.4100",
            "size": 90
          },
          {
            "price": "0.4300",
            "size": 70
          }
        ],
        "lastTrade": "0.4000"
      },
      "feeDeltaCents": 8,
      "filledShares": 10,
      "cancelledShares": 0,
      "limitCents": 41
    },
    {
      "op": "sell",
      "code": null,
      "availableCashCents": 9859,
      "frozenCashCents": 0,
      "walletCents": 9859,
      "openCostCents": 0,
      "realizedPnlCents": -141,
      "cumulativeFeeCents": 11,
      "positions": [],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.2800",
        "bestAsk": "0.3000",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.2900",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.2800",
            "size": 20
          }
        ],
        "asks": [
          {
            "price": "0.3000",
            "size": 20
          }
        ],
        "lastTrade": "0.2900"
      },
      "feeDeltaCents": 3,
      "filledShares": 10,
      "cancelledShares": 0,
      "limitCents": 28
    }
  ]
}
```

### inside-band

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 95.82 | 0.00 | 95.82 | 4.18 | 0.00 | 0.08 |
| quoteBook | OK | 95.82 | 0.00 | 95.82 | 4.18 | 0.00 | 0.08 |

```fixture
{
  "id": "fx-17-auto-tp-sl",
  "case": "inside-band",
  "relation": "THRESHOLD_TOUCH_VS_CLOSE",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9582,
      "frozenCashCents": 0,
      "walletCents": 9582,
      "openCostCents": 418,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 8,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 10,
          "costCents": 418
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.3900",
        "bestAsk": "0.4100",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4000",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3900",
            "size": 100
          },
          {
            "price": "0.3800",
            "size": 80
          }
        ],
        "asks": [
          {
            "price": "0.4100",
            "size": 90
          },
          {
            "price": "0.4300",
            "size": 70
          }
        ],
        "lastTrade": "0.4000"
      },
      "feeDeltaCents": 8,
      "filledShares": 10,
      "cancelledShares": 0,
      "limitCents": 41
    },
    {
      "op": "quoteBook",
      "code": null,
      "availableCashCents": 9582,
      "frozenCashCents": 0,
      "walletCents": 9582,
      "openCostCents": 418,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 8,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 10,
          "costCents": 418
        }
      ],
      "frozenShares": [],
      "market": "book",
      "quote": {
        "bestBid": "0.5000",
        "bestAsk": "0.5200",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.5100",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.5000",
            "size": 20
          }
        ],
        "asks": [
          {
            "price": "0.5200",
            "size": 20
          }
        ],
        "lastTrade": "0.5100"
      },
      "trigger": "NONE"
    }
  ]
}
```

### wide-stop

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 95.82 | 0.00 | 95.82 | 4.18 | 0.00 | 0.08 |
| sell | OK | 97.80 | 0.00 | 97.80 | 0.00 | -2.20 | 0.10 |

```fixture
{
  "id": "fx-17-auto-tp-sl",
  "case": "wide-stop",
  "relation": "THRESHOLD_TOUCH_VS_CLOSE",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9582,
      "frozenCashCents": 0,
      "walletCents": 9582,
      "openCostCents": 418,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 8,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 10,
          "costCents": 418
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.3900",
        "bestAsk": "0.4100",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4000",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3900",
            "size": 100
          },
          {
            "price": "0.3800",
            "size": 80
          }
        ],
        "asks": [
          {
            "price": "0.4100",
            "size": 90
          },
          {
            "price": "0.4300",
            "size": 70
          }
        ],
        "lastTrade": "0.4000"
      },
      "feeDeltaCents": 8,
      "filledShares": 10,
      "cancelledShares": 0,
      "limitCents": 41
    },
    {
      "op": "sell",
      "code": null,
      "availableCashCents": 9780,
      "frozenCashCents": 0,
      "walletCents": 9780,
      "openCostCents": 0,
      "realizedPnlCents": -220,
      "cumulativeFeeCents": 10,
      "positions": [],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.2000",
        "bestAsk": "0.3600",
        "spread": "0.1600",
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE",
        "reference": "0.2200",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.2000",
            "size": 20
          }
        ],
        "asks": [
          {
            "price": "0.3600",
            "size": 20
          }
        ],
        "lastTrade": "0.2200"
      },
      "feeDeltaCents": 2,
      "filledShares": 10,
      "cancelledShares": 0,
      "limitCents": 20
    }
  ]
}
```

## fx-18-whale-prefill

鲸鱼成交只预填，不代下单。鲸鱼模拟沿用 simulateWhaleTrade：吃掉第一档卖盘，再吃第二档的 12%。预填用吃完后的最优卖价，不用鲸鱼均价，也不自动提交。用户确认后才 FOK。

关系 `INDEPENDENT`。negRisk `{"qualified":false}`。

```json
{
  "observable": {
    "isSynthetic": true,
    "settlementInput": false,
    "unit": null,
    "timeZone": "UTC",
    "sample": null,
    "start": null,
    "status": "NO_UNDERLYING",
    "points": [],
    "delay": null
  },
  "monotonicitySkew": false
}
```

### prefill-then-fok

| 步骤 | 结果 | 可用 | 冻结 | 钱包 | 持仓成本 | 已实现 | 累计手续费 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OPEN | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| whale | OK | 100.00 | 0.00 | 100.00 | 0.00 | 0.00 | 0.00 |
| buy | OK | 97.86 | 0.00 | 97.86 | 2.14 | 0.00 | 0.04 |

```fixture
{
  "id": "fx-18-whale-prefill",
  "case": "prefill-then-fok",
  "relation": "INDEPENDENT",
  "steps": [
    {
      "op": "OPEN",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": []
    },
    {
      "op": "whale",
      "code": null,
      "availableCashCents": 10000,
      "frozenCashCents": 0,
      "walletCents": 10000,
      "openCostCents": 0,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 0,
      "positions": [],
      "frozenShares": [],
      "bookBefore": {
        "bids": [
          {
            "price": "0.3800",
            "size": 80
          }
        ],
        "asks": [
          {
            "price": "0.4000",
            "size": 50
          },
          {
            "price": "0.4200",
            "size": 100
          }
        ],
        "lastTrade": "0.3900"
      },
      "book": {
        "bids": [
          {
            "price": "0.3800",
            "size": 80
          }
        ],
        "asks": [
          {
            "price": "0.4200",
            "size": 88
          }
        ],
        "lastTrade": "0.4200"
      },
      "quote": {
        "bestBid": "0.3800",
        "bestAsk": "0.4200",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4000",
        "maxMidpointSpread": 0.1
      },
      "whaleShares": 62,
      "whaleValue": 25.04,
      "prefill": {
        "outcome": "YES",
        "side": "BUY",
        "limitCents": 42,
        "shares": null,
        "autoSubmit": false
      }
    },
    {
      "op": "buy",
      "code": null,
      "availableCashCents": 9786,
      "frozenCashCents": 0,
      "walletCents": 9786,
      "openCostCents": 214,
      "realizedPnlCents": 0,
      "cumulativeFeeCents": 4,
      "positions": [
        {
          "market": "book",
          "side": "YES",
          "shares": 5,
          "costCents": 214
        }
      ],
      "frozenShares": [],
      "quote": {
        "bestBid": "0.3800",
        "bestAsk": "0.4200",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4000",
        "maxMidpointSpread": 0.1
      },
      "book": {
        "bids": [
          {
            "price": "0.3800",
            "size": 80
          }
        ],
        "asks": [
          {
            "price": "0.4200",
            "size": 88
          }
        ],
        "lastTrade": "0.4200"
      },
      "feeDeltaCents": 4,
      "filledShares": 5,
      "cancelledShares": 0,
      "limitCents": 42
    }
  ]
}
```

登记统计：{"ids":309,"unique":309,"mapped":0,"open":309,"basicBinaryQuote":3,"readOnly":306}。

## 验收输入

订单时钟原点是 2027-01-01T00:00:00.000Z。`nowMs` 从 0 起算。每个案例从 10000 分、空持仓开始。

命令在 `inputs`。档位在 `books`，买盘和卖盘都写价格和股数。`match` 与鲸鱼成交写 `bookAfter`。上面 `fixture` 里的分保持不动。命令按流水逐条列出，RESOLVED 前面的 PROPOSED 也在命令里。

平局、涨跌和触及阈值在 `up-down-tie`。fx-06 收在 105。这条收在基准 100。8 个合成体育判定在 `sportsEvaluators`，来源是 `SYNTHETIC_DEMO`。309 个 gamma 标识仍是 OPEN。这些家族不回写 06。

```inputs
{
  "schemaVersion": 1,
  "clock": {
    "epoch": "2027-01-01T00:00:00.000Z",
    "nowMs": 0,
    "gtdMinimumLeadMs": 180000,
    "gtdSafetyBufferMs": 60000
  },
  "initial": {
    "currency": "USDT",
    "walletCents": 10000,
    "availableCashCents": 10000,
    "frozenCashCents": 0,
    "positions": []
  },
  "fees": {
    "buy": 0.02,
    "sell": 0.01,
    "split": 0,
    "merge": 0,
    "convert": 0,
    "claim": 0
  },
  "defaults": {
    "outcomeSide": "YES",
    "nowMs": 0
  },
  "books": {
    "b01": {
      "bids": [
        {
          "price": "0.3900",
          "size": 100
        },
        {
          "price": "0.3800",
          "size": 80
        }
      ],
      "asks": [
        {
          "price": "0.4100",
          "size": 90
        },
        {
          "price": "0.4300",
          "size": 70
        }
      ],
      "lastTrade": "0.4000",
      "quote": {
        "bestBid": "0.3900",
        "bestAsk": "0.4100",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4000",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b02": {
      "bids": [
        {
          "price": "0.5400",
          "size": 80
        }
      ],
      "asks": [
        {
          "price": "0.5600",
          "size": 40
        }
      ],
      "lastTrade": "0.5500",
      "quote": {
        "bestBid": "0.5400",
        "bestAsk": "0.5600",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.5500",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b03": {
      "bids": [
        {
          "price": "0.4000",
          "size": 50
        }
      ],
      "asks": [
        {
          "price": "0.5000",
          "size": 50
        }
      ],
      "lastTrade": "0.2000",
      "quote": {
        "bestBid": "0.4000",
        "bestAsk": "0.5000",
        "spread": "0.1000",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4500",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b04": {
      "bids": [
        {
          "price": "0.3000",
          "size": 100
        }
      ],
      "asks": [
        {
          "price": "0.4600",
          "size": 4
        },
        {
          "price": "0.5000",
          "size": 20
        }
      ],
      "lastTrade": "0.3300",
      "quote": {
        "bestBid": "0.3000",
        "bestAsk": "0.4600",
        "spread": "0.1600",
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE",
        "reference": "0.3300",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE"
      }
    },
    "b05": {
      "bids": [
        {
          "price": "0.2800",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.3000",
          "size": 10
        }
      ],
      "lastTrade": "0.2900",
      "quote": {
        "bestBid": "0.2800",
        "bestAsk": "0.3000",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.2900",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b06": {
      "bids": [
        {
          "price": "0.6000",
          "size": 80
        }
      ],
      "asks": [
        {
          "price": "0.6400",
          "size": 80
        }
      ],
      "lastTrade": "0.6200",
      "quote": {
        "bestBid": "0.6000",
        "bestAsk": "0.6400",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.6200",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b07": {
      "bids": [
        {
          "price": "0.3900",
          "size": 80
        }
      ],
      "asks": [
        {
          "price": "0.4300",
          "size": 80
        }
      ],
      "lastTrade": "0.4000",
      "quote": {
        "bestBid": "0.3900",
        "bestAsk": "0.4300",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4100",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b08": {
      "bids": [
        {
          "price": "0.3200",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.3400",
          "size": 20
        }
      ],
      "lastTrade": "0.3300",
      "quote": {
        "bestBid": "0.3200",
        "bestAsk": "0.3400",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.3300",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b09": {
      "bids": [
        {
          "price": "0.4600",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.4800",
          "size": 20
        }
      ],
      "lastTrade": "0.4700",
      "quote": {
        "bestBid": "0.4600",
        "bestAsk": "0.4800",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4700",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b10": {
      "bids": [
        {
          "price": "0.4200",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.4400",
          "size": 20
        }
      ],
      "lastTrade": "0.4300",
      "quote": {
        "bestBid": "0.4200",
        "bestAsk": "0.4400",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4300",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b11": {
      "bids": [
        {
          "price": "0.2300",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.2500",
          "size": 10
        }
      ],
      "lastTrade": "0.2400",
      "quote": {
        "bestBid": "0.2300",
        "bestAsk": "0.2500",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.2400",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b12": {
      "bids": [
        {
          "price": "0.5000",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.5200",
          "size": 10
        }
      ],
      "lastTrade": "0.5100",
      "quote": {
        "bestBid": "0.5000",
        "bestAsk": "0.5200",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.5100",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b13": {
      "bids": [
        {
          "price": "0.5900",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.6100",
          "size": 10
        }
      ],
      "lastTrade": "0.6000",
      "quote": {
        "bestBid": "0.5900",
        "bestAsk": "0.6100",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.6000",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b14": {
      "bids": [
        {
          "price": "0.3500",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.3700",
          "size": 10
        }
      ],
      "lastTrade": "0.3600",
      "quote": {
        "bestBid": "0.3500",
        "bestAsk": "0.3700",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.3600",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b15": {
      "bids": [
        {
          "price": "0.3800",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.4800",
          "size": 20
        }
      ],
      "lastTrade": "0.4400",
      "quote": {
        "bestBid": "0.3800",
        "bestAsk": "0.4800",
        "spread": "0.1000",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4300",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b16": {
      "bids": [
        {
          "price": "0.4800",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.5000",
          "size": 4
        }
      ],
      "lastTrade": "0.4900",
      "quote": {
        "bestBid": "0.4800",
        "bestAsk": "0.5000",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4900",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b17": {
      "bids": [
        {
          "price": "0.4400",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.4500",
          "size": 4
        },
        {
          "price": "0.5000",
          "size": 6
        }
      ],
      "lastTrade": "0.4400",
      "quote": {
        "bestBid": "0.4400",
        "bestAsk": "0.4500",
        "spread": "0.0100",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4450",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b18": {
      "bids": [
        {
          "price": "0.4000",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.6000",
          "size": 10
        }
      ],
      "lastTrade": "0.4500",
      "quote": {
        "bestBid": "0.4000",
        "bestAsk": "0.6000",
        "spread": "0.2000",
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE",
        "reference": "0.4500",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE"
      }
    },
    "b19": {
      "bids": [
        {
          "price": "0.4000",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.4800",
          "size": 4
        }
      ],
      "lastTrade": "0.4700",
      "quote": {
        "bestBid": "0.4000",
        "bestAsk": "0.4800",
        "spread": "0.0800",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4400",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b20": {
      "bids": [
        {
          "price": "0.3000",
          "size": 5
        }
      ],
      "asks": [
        {
          "price": "0.5000",
          "size": 5
        }
      ],
      "lastTrade": "0.3500",
      "quote": {
        "bestBid": "0.3000",
        "bestAsk": "0.5000",
        "spread": "0.2000",
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE",
        "reference": "0.3500",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE"
      }
    },
    "b21": {
      "bids": [
        {
          "price": "0.6000",
          "size": 2
        },
        {
          "price": "0.5800",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.7000",
          "size": 10
        }
      ],
      "lastTrade": "0.6100",
      "quote": {
        "bestBid": "0.6000",
        "bestAsk": "0.7000",
        "spread": "0.1000",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.6500",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b22": {
      "bids": [
        {
          "price": "0.4000",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.4200",
          "size": 10
        }
      ],
      "lastTrade": "0.4100",
      "quote": {
        "bestBid": "0.4000",
        "bestAsk": "0.4200",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4100",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b23": {
      "bids": [
        {
          "price": "0.3900",
          "size": 5
        }
      ],
      "asks": [
        {
          "price": "0.5000",
          "size": 5
        }
      ],
      "lastTrade": "0.4000",
      "quote": {
        "bestBid": "0.3900",
        "bestAsk": "0.5000",
        "spread": "0.1100",
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE",
        "reference": "0.4000",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE"
      }
    },
    "b24": {
      "bids": [
        {
          "price": "0.6000",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.7000",
          "size": 10
        }
      ],
      "lastTrade": "0.6100",
      "quote": {
        "bestBid": "0.6000",
        "bestAsk": "0.7000",
        "spread": "0.1000",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.6500",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b25": {
      "bids": [
        {
          "price": "0.4800",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.5000",
          "size": 20
        }
      ],
      "lastTrade": "0.4900",
      "quote": {
        "bestBid": "0.4800",
        "bestAsk": "0.5000",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4900",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b26": {
      "bids": [
        {
          "price": "0.6000",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.7000",
          "size": 10
        }
      ],
      "lastTrade": "0.6100",
      "quote": {
        "bestBid": "0.6000",
        "bestAsk": "0.7000",
        "spread": "0.1000",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.6500",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b27": {
      "bids": [
        {
          "price": "0.7200",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.7400",
          "size": 20
        }
      ],
      "lastTrade": "0.7300",
      "quote": {
        "bestBid": "0.7200",
        "bestAsk": "0.7400",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.7300",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b28": {
      "bids": [
        {
          "price": "0.2800",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.3000",
          "size": 20
        }
      ],
      "lastTrade": "0.2900",
      "quote": {
        "bestBid": "0.2800",
        "bestAsk": "0.3000",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.2900",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b29": {
      "bids": [
        {
          "price": "0.5000",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.5200",
          "size": 20
        }
      ],
      "lastTrade": "0.5100",
      "quote": {
        "bestBid": "0.5000",
        "bestAsk": "0.5200",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.5100",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b30": {
      "bids": [
        {
          "price": "0.2000",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.3600",
          "size": 20
        }
      ],
      "lastTrade": "0.2200",
      "quote": {
        "bestBid": "0.2000",
        "bestAsk": "0.3600",
        "spread": "0.1600",
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE",
        "reference": "0.2200",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE"
      }
    },
    "b31": {
      "bids": [
        {
          "price": "0.3800",
          "size": 80
        }
      ],
      "asks": [
        {
          "price": "0.4000",
          "size": 50
        },
        {
          "price": "0.4200",
          "size": 100
        }
      ],
      "lastTrade": "0.3900",
      "quote": {
        "bestBid": "0.3800",
        "bestAsk": "0.4000",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.3900",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "whale-after": {
      "bids": [
        {
          "price": "0.3800",
          "size": 80
        }
      ],
      "asks": [
        {
          "price": "0.4200",
          "size": 88
        }
      ],
      "lastTrade": "0.4200",
      "quote": {
        "bestBid": "0.3800",
        "bestAsk": "0.4200",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4000",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b33": {
      "bids": [
        {
          "price": "0.3600",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.4000",
          "size": 20
        }
      ],
      "lastTrade": "0.3800",
      "quote": {
        "bestBid": "0.3600",
        "bestAsk": "0.4000",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.3800",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b34": {
      "bids": [
        {
          "price": "0.3400",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.3800",
          "size": 20
        }
      ],
      "lastTrade": "0.3600",
      "quote": {
        "bestBid": "0.3400",
        "bestAsk": "0.3800",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.3600",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b35": {
      "bids": [
        {
          "price": "0.5200",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.5500",
          "size": 20
        }
      ],
      "lastTrade": "0.5300",
      "quote": {
        "bestBid": "0.5200",
        "bestAsk": "0.5500",
        "spread": "0.0300",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.5350",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b36": {
      "bids": [
        {
          "price": "0.2200",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.2600",
          "size": 20
        }
      ],
      "lastTrade": "0.2400",
      "quote": {
        "bestBid": "0.2200",
        "bestAsk": "0.2600",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.2400",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b37": {
      "bids": [
        {
          "price": "0.4000",
          "size": 30
        }
      ],
      "asks": [
        {
          "price": "0.4400",
          "size": 30
        }
      ],
      "lastTrade": "0.4200",
      "quote": {
        "bestBid": "0.4000",
        "bestAsk": "0.4400",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4200",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b38": {
      "bids": [
        {
          "price": "0.1200",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.1600",
          "size": 20
        }
      ],
      "lastTrade": "0.1400",
      "quote": {
        "bestBid": "0.1200",
        "bestAsk": "0.1600",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.1400",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b39": {
      "bids": [
        {
          "price": "0.0500",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.0800",
          "size": 10
        }
      ],
      "lastTrade": "0.0600",
      "quote": {
        "bestBid": "0.0500",
        "bestAsk": "0.0800",
        "spread": "0.0300",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.0650",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b40": {
      "bids": [
        {
          "price": "0.1800",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.3000",
          "size": 10
        }
      ],
      "lastTrade": "0.1900",
      "quote": {
        "bestBid": "0.1800",
        "bestAsk": "0.3000",
        "spread": "0.1200",
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE",
        "reference": "0.1900",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": true,
        "referenceSource": "LAST_TRADE"
      }
    },
    "b41": {
      "bids": [
        {
          "price": "0.2200",
          "size": 15
        }
      ],
      "asks": [
        {
          "price": "0.2600",
          "size": 15
        }
      ],
      "lastTrade": "0.2400",
      "quote": {
        "bestBid": "0.2200",
        "bestAsk": "0.2600",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.2400",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b42": {
      "bids": [
        {
          "price": "0.6100",
          "size": 40
        }
      ],
      "asks": [
        {
          "price": "0.6300",
          "size": 40
        }
      ],
      "lastTrade": "0.6200",
      "quote": {
        "bestBid": "0.6100",
        "bestAsk": "0.6300",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.6200",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b43": {
      "bids": [
        {
          "price": "0.3500",
          "size": 40
        }
      ],
      "asks": [
        {
          "price": "0.3700",
          "size": 40
        }
      ],
      "lastTrade": "0.3600",
      "quote": {
        "bestBid": "0.3500",
        "bestAsk": "0.3700",
        "spread": "0.0200",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.3600",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b44": {
      "bids": [
        {
          "price": "0.2800",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.3200",
          "size": 20
        }
      ],
      "lastTrade": "0.3000",
      "quote": {
        "bestBid": "0.2800",
        "bestAsk": "0.3200",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.3000",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b45": {
      "bids": [
        {
          "price": "0.4000",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.4400",
          "size": 20
        }
      ],
      "lastTrade": "0.4200",
      "quote": {
        "bestBid": "0.4000",
        "bestAsk": "0.4400",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4200",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b46": {
      "bids": [
        {
          "price": "0.2600",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.3000",
          "size": 20
        }
      ],
      "lastTrade": "0.2800",
      "quote": {
        "bestBid": "0.2600",
        "bestAsk": "0.3000",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.2800",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b47": {
      "bids": [
        {
          "price": "0.3300",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.3600",
          "size": 20
        }
      ],
      "lastTrade": "0.3400",
      "quote": {
        "bestBid": "0.3300",
        "bestAsk": "0.3600",
        "spread": "0.0300",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.3450",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b48": {
      "bids": [
        {
          "price": "0.4800",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.5200",
          "size": 20
        }
      ],
      "lastTrade": "0.4900",
      "quote": {
        "bestBid": "0.4800",
        "bestAsk": "0.5200",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.5000",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b49": {
      "bids": [
        {
          "price": "0.5500",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.5800",
          "size": 20
        }
      ],
      "lastTrade": "0.5600",
      "quote": {
        "bestBid": "0.5500",
        "bestAsk": "0.5800",
        "spread": "0.0300",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.5650",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b50": {
      "bids": [
        {
          "price": "0.4600",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.4900",
          "size": 20
        }
      ],
      "lastTrade": "0.4700",
      "quote": {
        "bestBid": "0.4600",
        "bestAsk": "0.4900",
        "spread": "0.0300",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4750",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b51": {
      "bids": [
        {
          "price": "0.4400",
          "size": 25
        }
      ],
      "asks": [
        {
          "price": "0.4700",
          "size": 25
        }
      ],
      "lastTrade": "0.4500",
      "quote": {
        "bestBid": "0.4400",
        "bestAsk": "0.4700",
        "spread": "0.0300",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.4550",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b52": {
      "bids": [
        {
          "price": "0.5800",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.6100",
          "size": 20
        }
      ],
      "lastTrade": "0.5900",
      "quote": {
        "bestBid": "0.5800",
        "bestAsk": "0.6100",
        "spread": "0.0300",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.5950",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b53": {
      "bids": [
        {
          "price": "0.6300",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.6600",
          "size": 20
        }
      ],
      "lastTrade": "0.6400",
      "quote": {
        "bestBid": "0.6300",
        "bestAsk": "0.6600",
        "spread": "0.0300",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.6450",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b54": {
      "bids": [
        {
          "price": "0.2200",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.2500",
          "size": 20
        }
      ],
      "lastTrade": "0.2300",
      "quote": {
        "bestBid": "0.2200",
        "bestAsk": "0.2500",
        "spread": "0.0300",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.2350",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b55": {
      "bids": [
        {
          "price": "0.2100",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.2400",
          "size": 20
        }
      ],
      "lastTrade": "0.2200",
      "quote": {
        "bestBid": "0.2100",
        "bestAsk": "0.2400",
        "spread": "0.0300",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.2250",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b56": {
      "bids": [
        {
          "price": "0.5000",
          "size": 20
        }
      ],
      "asks": [
        {
          "price": "0.5400",
          "size": 20
        }
      ],
      "lastTrade": "0.5200",
      "quote": {
        "bestBid": "0.5000",
        "bestAsk": "0.5400",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.5200",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    },
    "b57": {
      "bids": [
        {
          "price": "0.1800",
          "size": 15
        }
      ],
      "asks": [
        {
          "price": "0.2200",
          "size": 15
        }
      ],
      "lastTrade": "0.1900",
      "quote": {
        "bestBid": "0.1800",
        "bestAsk": "0.2200",
        "spread": "0.0400",
        "isWideSpread": false,
        "referenceSource": "MIDPOINT",
        "reference": "0.2000",
        "maxMidpointSpread": 0.1
      },
      "evidence": {
        "isSynthetic": true,
        "probabilityDerived": false,
        "isWideSpread": false,
        "referenceSource": "MIDPOINT"
      }
    }
  },
  "traces": [
    {
      "id": "fx-01-independent-both-true",
      "relation": "INDEPENDENT",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "both-yes",
          "commands": [
            {
              "op": "buy",
              "market": "statement",
              "type": "FOK",
              "shares": 10,
              "limitCents": 41,
              "side": "YES",
              "book": "b01"
            },
            {
              "op": "buy",
              "market": "cast",
              "type": "FOK",
              "shares": 10,
              "limitCents": 56,
              "side": "YES",
              "book": "b02"
            },
            {
              "op": "status",
              "market": "statement",
              "status": "PROPOSED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "statement",
              "status": "RESOLVED",
              "resolution": "YES"
            },
            {
              "op": "claim",
              "market": "statement",
              "side": "YES",
              "key": "statement-yes"
            },
            {
              "op": "claimReplay",
              "key": "statement-yes"
            },
            {
              "op": "status",
              "market": "cast",
              "status": "PROPOSED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "cast",
              "status": "RESOLVED",
              "resolution": "YES"
            },
            {
              "op": "claim",
              "market": "cast",
              "side": "YES",
              "key": "cast-yes"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-02-wide-spread-vwap",
      "relation": "INDEPENDENT",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "wide-buy",
          "commands": [
            {
              "op": "quoteBook",
              "market": "boundary",
              "book": "b03"
            },
            {
              "op": "buy",
              "market": "wide",
              "type": "FOK",
              "shares": 10,
              "limitCents": 50,
              "side": "YES",
              "book": "b04"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-03-negrisk-other",
      "relation": "MUTUALLY_EXCLUSIVE_EXHAUSTIVE",
      "negRisk": {
        "qualified": true,
        "augmented": true,
        "named": [
          "candidate-a",
          "candidate-b"
        ],
        "other": "other",
        "placeholder": "待命名",
        "placeholderTradeable": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "convert-other",
          "commands": [
            {
              "op": "convert",
              "expect": "NOT_ELIGIBLE",
              "qualified": false
            },
            {
              "op": "placeholder",
              "expect": "PLACEHOLDER_NOT_TRADEABLE"
            },
            {
              "op": "buy",
              "market": "candidate-a",
              "side": "NO",
              "type": "FOK",
              "shares": 1,
              "limitCents": 30,
              "book": "b05"
            },
            {
              "op": "convert",
              "shares": 1,
              "qualified": true,
              "from": "candidate-a",
              "targets": [
                "candidate-b",
                "other"
              ]
            },
            {
              "op": "status",
              "market": "other",
              "status": "PROPOSED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "other",
              "status": "RESOLVED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "candidate-a",
              "status": "PROPOSED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "candidate-a",
              "expect": "EXCLUSIVE_CONFLICT",
              "status": "RESOLVED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "candidate-a",
              "status": "DISPUTED"
            },
            {
              "op": "status",
              "market": "candidate-a",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "candidate-b",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "candidate-b",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "claim",
              "market": "other",
              "side": "YES",
              "key": "other-yes"
            },
            {
              "op": "claimReplay",
              "key": "other-yes"
            },
            {
              "op": "claim",
              "market": "candidate-b",
              "side": "YES",
              "key": "b-yes"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-04-deadline-inversion",
      "relation": "CUMULATIVE_DEADLINE",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": true,
      "cases": [
        {
          "case": "skew-then-both-true",
          "commands": [
            {
              "op": "quoteBook",
              "market": "by-june",
              "book": "b06"
            },
            {
              "op": "quoteBook",
              "market": "by-july",
              "book": "b07"
            },
            {
              "op": "buy",
              "market": "by-july",
              "type": "FOK",
              "shares": 10,
              "limitCents": 43,
              "side": "YES",
              "book": "b07"
            },
            {
              "op": "status",
              "market": "by-june",
              "status": "PROPOSED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "by-june",
              "status": "RESOLVED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "by-july",
              "status": "PROPOSED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "by-july",
              "status": "RESOLVED",
              "resolution": "YES"
            },
            {
              "op": "claim",
              "market": "by-july",
              "side": "YES",
              "key": "july"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-05-first-occurrence",
      "relation": "FIRST_OCCURRENCE_BUCKET",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "february",
          "commands": [
            {
              "op": "buy",
              "market": "feb",
              "type": "FOK",
              "shares": 8,
              "limitCents": 34,
              "side": "YES",
              "book": "b08"
            },
            {
              "op": "status",
              "market": "feb",
              "status": "PROPOSED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "feb",
              "status": "RESOLVED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "jan",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "jan",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "mar",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "mar",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "claim",
              "market": "feb",
              "side": "YES",
              "key": "feb"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-06-touch-and-close",
      "relation": "THRESHOLD_TOUCH_VS_CLOSE",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "touch-yes-close-no",
          "commands": [
            {
              "op": "buy",
              "market": "touch",
              "type": "FOK",
              "shares": 5,
              "limitCents": 48,
              "side": "YES",
              "book": "b09"
            },
            {
              "op": "buy",
              "market": "close",
              "type": "FOK",
              "shares": 5,
              "limitCents": 44,
              "side": "YES",
              "book": "b10"
            },
            {
              "op": "wait",
              "on": true
            },
            {
              "op": "claim",
              "market": "touch",
              "side": "YES",
              "expect": "WAITING",
              "key": "early"
            },
            {
              "op": "wait",
              "on": false
            },
            {
              "op": "status",
              "market": "touch",
              "status": "PROPOSED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "touch",
              "status": "RESOLVED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "close",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "close",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "claim",
              "market": "touch",
              "side": "YES",
              "key": "touch"
            },
            {
              "op": "claim",
              "market": "close",
              "side": "YES",
              "key": "close"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-07-price-ranges",
      "relation": "MUTUALLY_EXCLUSIVE_EXHAUSTIVE",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "upper-bound",
          "commands": [
            {
              "op": "buy",
              "market": "range-low",
              "type": "FOK",
              "shares": 4,
              "limitCents": 25,
              "side": "YES",
              "book": "b11"
            },
            {
              "op": "buy",
              "market": "range-mid",
              "type": "FOK",
              "shares": 4,
              "limitCents": 52,
              "side": "YES",
              "book": "b12"
            },
            {
              "op": "status",
              "market": "range-mid",
              "status": "PROPOSED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "range-mid",
              "status": "RESOLVED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "range-low",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "range-low",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "range-high",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "range-high",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "claim",
              "market": "range-mid",
              "side": "YES",
              "key": "mid"
            },
            {
              "op": "claim",
              "market": "range-low",
              "side": "YES",
              "key": "low"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-08-rate-buckets",
      "relation": "ORDERED_DISCRETE_BUCKET",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "minus-25",
          "commands": [
            {
              "op": "buy",
              "market": "bp-25",
              "type": "FOK",
              "shares": 6,
              "limitCents": 61,
              "side": "YES",
              "book": "b13"
            },
            {
              "op": "status",
              "market": "bp-25",
              "status": "PROPOSED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "bp-25",
              "status": "RESOLVED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "bp-50",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "bp-50",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "bp-0",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "bp-0",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "claim",
              "market": "bp-25",
              "side": "YES",
              "key": "bp"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-09-temperature-empty",
      "relation": "ORDERED_DISCRETE_BUCKET",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "empty",
          "commands": [
            {
              "op": "noop"
            },
            {
              "op": "claim",
              "market": "temp-30",
              "side": "YES",
              "expect": "NOT_SETTLED",
              "key": "temp"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-10-mention-count",
      "relation": "ORDERED_DISCRETE_BUCKET",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "five",
          "commands": [
            {
              "op": "buy",
              "market": "count-5-plus",
              "type": "FOK",
              "shares": 5,
              "limitCents": 37,
              "side": "YES",
              "book": "b14"
            },
            {
              "op": "status",
              "market": "count-5-plus",
              "status": "PROPOSED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "count-5-plus",
              "status": "RESOLVED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "count-0",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "count-0",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "count-1-2",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "count-1-2",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "claim",
              "market": "count-5-plus",
              "side": "YES",
              "key": "count"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-11-sports-open-lock",
      "relation": "PARAMETRIC_SPORTS",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "lock",
          "commands": [
            {
              "op": "buy",
              "market": "moneyline",
              "type": "GTC",
              "shares": 5,
              "limitCents": 40,
              "side": "YES",
              "book": "b15"
            },
            {
              "op": "gate",
              "market": "moneyline",
              "gate": "DELAYED"
            },
            {
              "op": "buy",
              "market": "moneyline",
              "type": "FOK",
              "shares": 1,
              "limitCents": 48,
              "expect": "DELAYED",
              "side": "YES",
              "book": "b15"
            },
            {
              "op": "gate",
              "market": "moneyline",
              "gate": "SUSPENDED"
            },
            {
              "op": "buy",
              "market": "moneyline",
              "type": "FOK",
              "shares": 1,
              "limitCents": 48,
              "expect": "SUSPENDED",
              "side": "YES",
              "book": "b15"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-12-combo-half-leg",
      "relation": "INDEPENDENT",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "half",
          "commands": [
            {
              "op": "comboReject",
              "expect": "COMBO_LEG_CONFLICT",
              "legs": [
                {
                  "market": "match-1",
                  "outcome": "home"
                },
                {
                  "market": "match-1",
                  "outcome": "away"
                }
              ],
              "reason": "COMBO_LEG_CONFLICT"
            },
            {
              "op": "quote",
              "id": "q-expire",
              "priceCents": 18,
              "sets": 10,
              "legRefCents": [
                60,
                50,
                40
              ],
              "atMs": 0,
              "ttlMs": 15000
            },
            {
              "op": "accept",
              "expect": "QUOTE_EXPIRED",
              "id": "q-expire",
              "atMs": 15000
            },
            {
              "op": "quote",
              "id": "q-ok",
              "priceCents": 18,
              "sets": 10,
              "legRefCents": [
                60,
                50,
                40
              ],
              "atMs": 20000,
              "ttlMs": 15000
            },
            {
              "op": "accept",
              "id": "q-ok",
              "atMs": 34999
            },
            {
              "op": "comboClaim",
              "key": "combo-half",
              "payoutPerSetCents": 50,
              "legPayouts": [
                1,
                0.5,
                1
              ]
            },
            {
              "op": "comboReplay",
              "key": "combo-half"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-13-combo-void-leg",
      "relation": "INDEPENDENT",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "void",
          "commands": [
            {
              "op": "comboReject",
              "expect": "NO_QUOTE",
              "reason": "NO_QUOTE"
            },
            {
              "op": "quote",
              "id": "q-void",
              "priceCents": 18,
              "sets": 10,
              "legRefCents": [
                60,
                50,
                40
              ],
              "atMs": 0,
              "ttlMs": 15000
            },
            {
              "op": "accept",
              "id": "q-void",
              "atMs": 1000
            },
            {
              "op": "comboClaim",
              "key": "combo-void",
              "payoutPerSetCents": 100,
              "legPayouts": [
                1,
                "VOID_REMOVED",
                1
              ],
              "voidLeg": "leg-b"
            },
            {
              "op": "comboReplay",
              "key": "combo-void"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-14-fok-fak",
      "relation": "INDEPENDENT",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "fok-reject",
          "commands": [
            {
              "op": "buy",
              "market": "book",
              "type": "FOK",
              "shares": 10,
              "limitCents": 50,
              "expect": "FOK_UNFILLED",
              "side": "YES",
              "book": "b16"
            }
          ]
        },
        {
          "case": "fok-fill",
          "commands": [
            {
              "op": "buy",
              "market": "book",
              "type": "FOK",
              "shares": 10,
              "limitCents": 50,
              "side": "YES",
              "book": "b17"
            }
          ]
        },
        {
          "case": "fak-partial",
          "commands": [
            {
              "op": "buy",
              "market": "book",
              "type": "FAK",
              "shares": 10,
              "limitCents": 50,
              "side": "YES",
              "book": "b16"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-15-resting-and-post-only",
      "relation": "INDEPENDENT",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "gtc-partial-cancel",
          "commands": [
            {
              "op": "buy",
              "market": "book",
              "type": "GTC",
              "shares": 10,
              "limitCents": 50,
              "side": "YES",
              "book": "b18"
            },
            {
              "op": "match",
              "market": "book",
              "book": "b19",
              "replacesBook": true
            },
            {
              "op": "cancel"
            }
          ]
        },
        {
          "case": "gtd-too-soon",
          "commands": [
            {
              "op": "buy",
              "market": "book",
              "type": "GTD",
              "shares": 5,
              "limitCents": 40,
              "nowMs": 0,
              "expirationMs": 179000,
              "expect": "GTD_TOO_SOON",
              "side": "YES",
              "book": "b20"
            }
          ]
        },
        {
          "case": "gtd-sell-expire",
          "commands": [
            {
              "op": "split",
              "market": "book",
              "shares": 10
            },
            {
              "op": "sell",
              "market": "book",
              "side": "YES",
              "type": "GTD",
              "shares": 7,
              "limitCents": 60,
              "nowMs": 0,
              "expirationMs": 180000,
              "book": "b21"
            },
            {
              "op": "expire",
              "nowMs": 120000
            }
          ]
        },
        {
          "case": "post-only-equal-ask",
          "commands": [
            {
              "op": "buy",
              "market": "book",
              "type": "GTC",
              "shares": 5,
              "limitCents": 42,
              "postOnly": true,
              "expect": "POST_ONLY_CROSS",
              "side": "YES",
              "book": "b22"
            }
          ]
        },
        {
          "case": "post-only-rest",
          "commands": [
            {
              "op": "buy",
              "market": "book",
              "type": "GTC",
              "shares": 5,
              "limitCents": 41,
              "postOnly": true,
              "side": "YES",
              "book": "b22"
            }
          ]
        },
        {
          "case": "post-only-fok",
          "commands": [
            {
              "op": "buy",
              "market": "book",
              "type": "FOK",
              "shares": 5,
              "limitCents": 40,
              "postOnly": true,
              "expect": "INVALID_REQUEST",
              "side": "YES",
              "book": "b23"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-16-positions-claim",
      "relation": "INDEPENDENT",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "dispute-half",
          "commands": [
            {
              "op": "split",
              "market": "book",
              "shares": 10
            },
            {
              "op": "merge",
              "market": "book",
              "shares": 4
            },
            {
              "op": "sell",
              "market": "book",
              "side": "YES",
              "type": "FAK",
              "shares": 2,
              "limitCents": 60,
              "book": "b24"
            },
            {
              "op": "status",
              "market": "book",
              "status": "PAUSED"
            },
            {
              "op": "claim",
              "market": "book",
              "side": "YES",
              "expect": "NOT_SETTLED",
              "key": "early"
            },
            {
              "op": "status",
              "market": "book",
              "status": "PROPOSED",
              "resolution": "HALF"
            },
            {
              "op": "claim",
              "market": "book",
              "side": "YES",
              "expect": "NOT_SETTLED",
              "key": "proposed"
            },
            {
              "op": "status",
              "market": "book",
              "status": "DISPUTED"
            },
            {
              "op": "claim",
              "market": "book",
              "side": "NO",
              "expect": "NOT_SETTLED",
              "key": "disputed"
            },
            {
              "op": "status",
              "market": "book",
              "status": "RESOLVED",
              "resolution": "HALF",
              "allowHalf": true
            },
            {
              "op": "claim",
              "market": "book",
              "side": "YES",
              "key": "half-yes"
            },
            {
              "op": "claim",
              "market": "book",
              "side": "NO",
              "key": "half-no"
            },
            {
              "op": "claimReplay",
              "key": "half-yes"
            }
          ]
        },
        {
          "case": "full-sell",
          "commands": [
            {
              "op": "buy",
              "market": "book",
              "type": "FOK",
              "shares": 10,
              "limitCents": 50,
              "side": "YES",
              "book": "b25"
            },
            {
              "op": "sell",
              "market": "book",
              "side": "YES",
              "type": "FAK",
              "shares": 10,
              "limitCents": 60,
              "book": "b26"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-17-auto-tp-sl",
      "relation": "THRESHOLD_TOUCH_VS_CLOSE",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "take-profit",
          "commands": [
            {
              "op": "buy",
              "market": "book",
              "type": "FOK",
              "shares": 10,
              "limitCents": 41,
              "side": "YES",
              "book": "b01"
            },
            {
              "op": "sell",
              "market": "book",
              "side": "YES",
              "type": "FAK",
              "shares": 10,
              "limitCents": 72,
              "trigger": "TP",
              "book": "b27"
            },
            {
              "op": "sell",
              "market": "book",
              "side": "YES",
              "type": "FAK",
              "shares": 10,
              "limitCents": 72,
              "expect": "NO_POSITION",
              "trigger": "TP",
              "book": "b27"
            }
          ]
        },
        {
          "case": "stop-loss",
          "commands": [
            {
              "op": "buy",
              "market": "book",
              "type": "FOK",
              "shares": 10,
              "limitCents": 41,
              "side": "YES",
              "book": "b01"
            },
            {
              "op": "sell",
              "market": "book",
              "side": "YES",
              "type": "FAK",
              "shares": 10,
              "limitCents": 28,
              "trigger": "SL",
              "book": "b28"
            }
          ]
        },
        {
          "case": "inside-band",
          "commands": [
            {
              "op": "buy",
              "market": "book",
              "type": "FOK",
              "shares": 10,
              "limitCents": 41,
              "side": "YES",
              "book": "b01"
            },
            {
              "op": "quoteBook",
              "market": "book",
              "trigger": "NONE",
              "book": "b29"
            }
          ]
        },
        {
          "case": "wide-stop",
          "commands": [
            {
              "op": "buy",
              "market": "book",
              "type": "FOK",
              "shares": 10,
              "limitCents": 41,
              "side": "YES",
              "book": "b01"
            },
            {
              "op": "sell",
              "market": "book",
              "side": "YES",
              "type": "FAK",
              "shares": 10,
              "limitCents": 20,
              "trigger": "SL",
              "book": "b30"
            }
          ]
        }
      ]
    },
    {
      "id": "fx-18-whale-prefill",
      "relation": "INDEPENDENT",
      "negRisk": {
        "qualified": false
      },
      "monotonicitySkew": false,
      "cases": [
        {
          "case": "prefill-then-fok",
          "commands": [
            {
              "op": "whale",
              "market": "book",
              "book": "b31",
              "replacesBook": true,
              "bookAfter": "whale-after",
              "takeShares": 62,
              "resolvedLimitCents": 42
            },
            {
              "op": "buy",
              "market": "book",
              "type": "FOK",
              "shares": 5,
              "limitCents": "PREFILL",
              "side": "YES",
              "book": "whale-after"
            }
          ]
        }
      ]
    }
  ],
  "bookChanges": [
    {
      "trace": "fx-15-resting-and-post-only",
      "case": "gtc-partial-cancel",
      "op": "match",
      "book": "b19",
      "bookAfter": null
    },
    {
      "trace": "fx-18-whale-prefill",
      "case": "prefill-then-fok",
      "op": "whale",
      "book": "b31",
      "bookAfter": "whale-after"
    }
  ],
  "supplements": [
    {
      "id": "up-down-tie",
      "relation": "THRESHOLD_TOUCH_VS_CLOSE",
      "negRisk": {
        "qualified": false
      },
      "cases": [
        {
          "case": "tie-at-baseline",
          "commands": [
            {
              "op": "buy",
              "market": "px-tie",
              "type": "FOK",
              "shares": 4,
              "limitCents": 48,
              "side": "YES",
              "book": "b09"
            },
            {
              "op": "status",
              "market": "px-tie",
              "status": "PROPOSED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "px-tie",
              "status": "RESOLVED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "px-up",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "px-up",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "px-down",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "px-down",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "px-touch",
              "status": "PROPOSED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "px-touch",
              "status": "RESOLVED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "market": "px-close-110",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "market": "px-close-110",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "claim",
              "market": "px-tie",
              "side": "YES",
              "key": "px-tie"
            }
          ],
          "expect": [
            {
              "op": "OPEN",
              "code": null,
              "availableCashCents": 10000,
              "frozenCashCents": 0,
              "walletCents": 10000,
              "openCostCents": 0,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 0
            },
            {
              "op": "buy",
              "code": null,
              "availableCashCents": 9804,
              "frozenCashCents": 0,
              "walletCents": 9804,
              "openCostCents": 196,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 4,
              "market": "px-tie"
            },
            {
              "op": "status",
              "code": null,
              "availableCashCents": 9804,
              "frozenCashCents": 0,
              "walletCents": 9804,
              "openCostCents": 196,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 4,
              "market": "px-tie",
              "status": "PROPOSED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "code": null,
              "availableCashCents": 9804,
              "frozenCashCents": 0,
              "walletCents": 9804,
              "openCostCents": 196,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 4,
              "market": "px-tie",
              "status": "RESOLVED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "code": null,
              "availableCashCents": 9804,
              "frozenCashCents": 0,
              "walletCents": 9804,
              "openCostCents": 196,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 4,
              "market": "px-up",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "code": null,
              "availableCashCents": 9804,
              "frozenCashCents": 0,
              "walletCents": 9804,
              "openCostCents": 196,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 4,
              "market": "px-up",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "code": null,
              "availableCashCents": 9804,
              "frozenCashCents": 0,
              "walletCents": 9804,
              "openCostCents": 196,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 4,
              "market": "px-down",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "code": null,
              "availableCashCents": 9804,
              "frozenCashCents": 0,
              "walletCents": 9804,
              "openCostCents": 196,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 4,
              "market": "px-down",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "code": null,
              "availableCashCents": 9804,
              "frozenCashCents": 0,
              "walletCents": 9804,
              "openCostCents": 196,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 4,
              "market": "px-touch",
              "status": "PROPOSED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "code": null,
              "availableCashCents": 9804,
              "frozenCashCents": 0,
              "walletCents": 9804,
              "openCostCents": 196,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 4,
              "market": "px-touch",
              "status": "RESOLVED",
              "resolution": "YES"
            },
            {
              "op": "status",
              "code": null,
              "availableCashCents": 9804,
              "frozenCashCents": 0,
              "walletCents": 9804,
              "openCostCents": 196,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 4,
              "market": "px-close-110",
              "status": "PROPOSED",
              "resolution": "NO"
            },
            {
              "op": "status",
              "code": null,
              "availableCashCents": 9804,
              "frozenCashCents": 0,
              "walletCents": 9804,
              "openCostCents": 196,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 4,
              "market": "px-close-110",
              "status": "RESOLVED",
              "resolution": "NO"
            },
            {
              "op": "claim",
              "code": null,
              "availableCashCents": 10204,
              "frozenCashCents": 0,
              "walletCents": 10204,
              "openCostCents": 0,
              "realizedPnlCents": 204,
              "cumulativeFeeCents": 4,
              "market": "px-tie"
            }
          ]
        }
      ]
    },
    {
      "id": "rfq-sell",
      "relation": "INDEPENDENT",
      "negRisk": {
        "qualified": false
      },
      "cases": [
        {
          "case": "sell-expire-then-fill",
          "commands": [
            {
              "op": "quote",
              "side": "SELL",
              "id": "q-sell-expire",
              "priceCents": 22,
              "sets": 10,
              "legRefCents": [
                60,
                50,
                40
              ],
              "atMs": 0,
              "ttlMs": 15000
            },
            {
              "op": "accept",
              "expect": "QUOTE_EXPIRED",
              "id": "q-sell-expire",
              "atMs": 15000
            },
            {
              "op": "comboReject",
              "expect": "COMBO_LEG_CONFLICT",
              "legs": [
                {
                  "market": "match-1",
                  "outcome": "home"
                },
                {
                  "market": "match-1",
                  "outcome": "away"
                }
              ],
              "reason": "COMBO_LEG_CONFLICT"
            },
            {
              "op": "quote",
              "side": "BUY",
              "id": "q-buy-for-sell",
              "priceCents": 18,
              "sets": 10,
              "legRefCents": [
                60,
                50,
                40
              ],
              "atMs": 20000,
              "ttlMs": 15000
            },
            {
              "op": "accept",
              "id": "q-buy-for-sell",
              "atMs": 21000
            },
            {
              "op": "quote",
              "side": "SELL",
              "id": "q-sell-fill",
              "priceCents": 22,
              "sets": 10,
              "legRefCents": [
                60,
                50,
                40
              ],
              "atMs": 40000,
              "ttlMs": 15000
            },
            {
              "op": "accept",
              "id": "q-sell-fill",
              "atMs": 41000
            }
          ],
          "expect": [
            {
              "op": "OPEN",
              "code": null,
              "availableCashCents": 10000,
              "frozenCashCents": 0,
              "walletCents": 10000,
              "openCostCents": 0,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 0
            },
            {
              "op": "quote",
              "code": null,
              "availableCashCents": 10000,
              "frozenCashCents": 0,
              "walletCents": 10000,
              "openCostCents": 0,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 0
            },
            {
              "op": "accept",
              "code": "QUOTE_EXPIRED",
              "availableCashCents": 10000,
              "frozenCashCents": 0,
              "walletCents": 10000,
              "openCostCents": 0,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 0
            },
            {
              "op": "comboReject",
              "code": "COMBO_LEG_CONFLICT",
              "availableCashCents": 10000,
              "frozenCashCents": 0,
              "walletCents": 10000,
              "openCostCents": 0,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 0
            },
            {
              "op": "quote",
              "code": null,
              "availableCashCents": 10000,
              "frozenCashCents": 0,
              "walletCents": 10000,
              "openCostCents": 0,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 0
            },
            {
              "op": "accept",
              "code": null,
              "availableCashCents": 9816,
              "frozenCashCents": 0,
              "walletCents": 9816,
              "openCostCents": 184,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 4
            },
            {
              "op": "quote",
              "code": null,
              "availableCashCents": 9816,
              "frozenCashCents": 0,
              "walletCents": 9816,
              "openCostCents": 184,
              "realizedPnlCents": 0,
              "cumulativeFeeCents": 4
            },
            {
              "op": "accept",
              "code": null,
              "availableCashCents": 10034,
              "frozenCashCents": 0,
              "walletCents": 10034,
              "openCostCents": 0,
              "realizedPnlCents": 34,
              "cumulativeFeeCents": 6
            }
          ]
        }
      ]
    }
  ],
  "upDownTie": {
    "id": "up-down-tie",
    "distinctFrom": "fx-06 closes at 105",
    "isSynthetic": true,
    "probabilityDerived": false,
    "unit": "USD",
    "timeZone": "Asia/Taipei",
    "baseline": 100,
    "touchLine": 110,
    "sample": [
      {
        "at": "2027-03-20T01:00:00+08:00",
        "value": 100
      },
      {
        "at": "2027-03-20T01:20:00+08:00",
        "value": 112
      },
      {
        "at": "2027-03-20T02:00:00+08:00",
        "value": 100
      }
    ],
    "results": {
      "up": "NO",
      "down": "NO",
      "tie": "YES",
      "touch": "YES",
      "closeAtTouchLine": "NO"
    },
    "markets": [
      {
        "id": "px-up",
        "result": "NO",
        "book": "b33",
        "quote": {
          "bestBid": "0.3600",
          "bestAsk": "0.4000",
          "spread": "0.0400",
          "isWideSpread": false,
          "referenceSource": "MIDPOINT",
          "reference": "0.3800",
          "maxMidpointSpread": 0.1
        },
        "rule": "close > baseline"
      },
      {
        "id": "px-down",
        "result": "NO",
        "book": "b34",
        "quote": {
          "bestBid": "0.3400",
          "bestAsk": "0.3800",
          "spread": "0.0400",
          "isWideSpread": false,
          "referenceSource": "MIDPOINT",
          "reference": "0.3600",
          "maxMidpointSpread": 0.1
        },
        "rule": "close < baseline"
      },
      {
        "id": "px-tie",
        "result": "YES",
        "book": "b09",
        "quote": {
          "bestBid": "0.4600",
          "bestAsk": "0.4800",
          "spread": "0.0200",
          "isWideSpread": false,
          "referenceSource": "MIDPOINT",
          "reference": "0.4700",
          "maxMidpointSpread": 0.1
        },
        "rule": "close == baseline"
      },
      {
        "id": "px-touch",
        "result": "YES",
        "book": "b35",
        "quote": {
          "bestBid": "0.5200",
          "bestAsk": "0.5500",
          "spread": "0.0300",
          "isWideSpread": false,
          "referenceSource": "MIDPOINT",
          "reference": "0.5350",
          "maxMidpointSpread": 0.1
        },
        "rule": "any point >= touchLine"
      },
      {
        "id": "px-close-110",
        "result": "NO",
        "book": "b36",
        "quote": {
          "bestBid": "0.2200",
          "bestAsk": "0.2600",
          "spread": "0.0400",
          "isWideSpread": false,
          "referenceSource": "MIDPOINT",
          "reference": "0.2400",
          "maxMidpointSpread": 0.1
        },
        "rule": "close >= touchLine"
      }
    ]
  },
  "sportsEvaluators": [
    {
      "family": "MONEYLINE_2WAY",
      "ruleSource": "SYNTHETIC_DEMO",
      "registryEffect": "NONE",
      "providerStatus": "OPEN",
      "isSynthetic": true,
      "probabilityDerived": false,
      "score": {
        "home": 2,
        "away": 1
      },
      "drawLeg": false,
      "markets": [
        {
          "id": "syn-ml-home",
          "result": "YES",
          "book": "b42",
          "quote": {
            "bestBid": "0.6100",
            "bestAsk": "0.6300",
            "spread": "0.0200",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.6200",
            "maxMidpointSpread": 0.1
          }
        },
        {
          "id": "syn-ml-away",
          "result": "NO",
          "book": "b43",
          "quote": {
            "bestBid": "0.3500",
            "bestAsk": "0.3700",
            "spread": "0.0200",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.3600",
            "maxMidpointSpread": 0.1
          }
        }
      ]
    },
    {
      "family": "RESULT_3WAY",
      "ruleSource": "SYNTHETIC_DEMO",
      "registryEffect": "NONE",
      "providerStatus": "OPEN",
      "isSynthetic": true,
      "probabilityDerived": false,
      "score": {
        "home": 1,
        "away": 1
      },
      "markets": [
        {
          "id": "syn-3w-home",
          "result": "NO",
          "book": "b44",
          "quote": {
            "bestBid": "0.2800",
            "bestAsk": "0.3200",
            "spread": "0.0400",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.3000",
            "maxMidpointSpread": 0.1
          }
        },
        {
          "id": "syn-3w-draw",
          "result": "YES",
          "book": "b45",
          "quote": {
            "bestBid": "0.4000",
            "bestAsk": "0.4400",
            "spread": "0.0400",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.4200",
            "maxMidpointSpread": 0.1
          }
        },
        {
          "id": "syn-3w-away",
          "result": "NO",
          "book": "b46",
          "quote": {
            "bestBid": "0.2600",
            "bestAsk": "0.3000",
            "spread": "0.0400",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.2800",
            "maxMidpointSpread": 0.1
          }
        }
      ]
    },
    {
      "family": "HANDICAP_SPREAD",
      "ruleSource": "SYNTHETIC_DEMO",
      "registryEffect": "NONE",
      "providerStatus": "OPEN",
      "isSynthetic": true,
      "probabilityDerived": false,
      "score": {
        "home": 2,
        "away": 1
      },
      "margin": 1,
      "markets": [
        {
          "id": "syn-spread-home-m15",
          "result": "NO",
          "book": "b47",
          "quote": {
            "bestBid": "0.3300",
            "bestAsk": "0.3600",
            "spread": "0.0300",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.3450",
            "maxMidpointSpread": 0.1
          },
          "line": -1.5,
          "payoutPerShare": null
        },
        {
          "id": "syn-spread-home-m1",
          "result": "PUSH",
          "book": "b48",
          "quote": {
            "bestBid": "0.4800",
            "bestAsk": "0.5200",
            "spread": "0.0400",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.5000",
            "maxMidpointSpread": 0.1
          },
          "line": -1,
          "payoutPerShare": 0.5
        }
      ],
      "pushPayoutPerShare": 0.5
    },
    {
      "family": "TOTAL_OVER_UNDER",
      "ruleSource": "SYNTHETIC_DEMO",
      "registryEffect": "NONE",
      "providerStatus": "OPEN",
      "isSynthetic": true,
      "probabilityDerived": false,
      "total": 3,
      "markets": [
        {
          "id": "syn-total-over-2-5",
          "result": "YES",
          "book": "b49",
          "quote": {
            "bestBid": "0.5500",
            "bestAsk": "0.5800",
            "spread": "0.0300",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.5650",
            "maxMidpointSpread": 0.1
          },
          "line": 2.5,
          "side": "OVER"
        },
        {
          "id": "syn-total-over-3",
          "result": "PUSH",
          "book": "b50",
          "quote": {
            "bestBid": "0.4600",
            "bestAsk": "0.4900",
            "spread": "0.0300",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.4750",
            "maxMidpointSpread": 0.1
          },
          "line": 3,
          "side": "OVER",
          "payoutPerShare": 0.5
        }
      ],
      "pushPayoutPerShare": 0.5
    },
    {
      "family": "EXACT_SCORE_MATRIX",
      "ruleSource": "SYNTHETIC_DEMO",
      "registryEffect": "NONE",
      "providerStatus": "OPEN",
      "isSynthetic": true,
      "probabilityDerived": false,
      "renormalized": false,
      "observed": {
        "home": 2,
        "away": 1
      },
      "matrix": [
        {
          "id": "syn-score-2-1",
          "result": "YES",
          "book": "b37",
          "quote": {
            "bestBid": "0.4000",
            "bestAsk": "0.4400",
            "spread": "0.0400",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.4200",
            "maxMidpointSpread": 0.1
          },
          "home": 2,
          "away": 1
        },
        {
          "id": "syn-score-1-0",
          "result": "NO",
          "book": "b38",
          "quote": {
            "bestBid": "0.1200",
            "bestAsk": "0.1600",
            "spread": "0.0400",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.1400",
            "maxMidpointSpread": 0.1
          },
          "home": 1,
          "away": 0
        },
        {
          "id": "syn-score-0-0",
          "result": "NO",
          "book": "b39",
          "quote": {
            "bestBid": "0.0500",
            "bestAsk": "0.0800",
            "spread": "0.0300",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.0650",
            "maxMidpointSpread": 0.1
          },
          "home": 0,
          "away": 0
        },
        {
          "id": "syn-score-1-1",
          "result": "NO",
          "book": "b40",
          "quote": {
            "bestBid": "0.1800",
            "bestAsk": "0.3000",
            "spread": "0.1200",
            "isWideSpread": true,
            "referenceSource": "LAST_TRADE",
            "reference": "0.1900",
            "maxMidpointSpread": 0.1
          },
          "home": 1,
          "away": 1
        },
        {
          "id": "syn-score-other",
          "result": "NO",
          "book": "b41",
          "quote": {
            "bestBid": "0.2200",
            "bestAsk": "0.2600",
            "spread": "0.0400",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.2400",
            "maxMidpointSpread": 0.1
          },
          "home": null,
          "away": null
        }
      ]
    },
    {
      "family": "PLAYER_PROP_PROGRESS",
      "ruleSource": "SYNTHETIC_DEMO",
      "registryEffect": "NONE",
      "providerStatus": "OPEN",
      "isSynthetic": true,
      "probabilityDerived": false,
      "player": {
        "id": "demo-player-9",
        "metric": "points",
        "line": 20
      },
      "series": [
        {
          "at": "2027-06-01T20:12:00-04:00",
          "value": 18,
          "settlementInput": false,
          "progress": 0.9
        },
        {
          "at": "2027-06-01T21:40:00-04:00",
          "value": 22,
          "settlementInput": true,
          "progress": 1.1
        }
      ],
      "markets": [
        {
          "id": "syn-player-points-20",
          "result": "YES",
          "book": "b51",
          "quote": {
            "bestBid": "0.4400",
            "bestAsk": "0.4700",
            "spread": "0.0300",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.4550",
            "maxMidpointSpread": 0.1
          }
        }
      ]
    },
    {
      "family": "PERIOD_OR_SERIES",
      "ruleSource": "SYNTHETIC_DEMO",
      "registryEffect": "NONE",
      "providerStatus": "OPEN",
      "isSynthetic": true,
      "probabilityDerived": false,
      "overtimePolicy": "MAPS_HAVE_NO_EXTRA_TIME",
      "maps": [
        {
          "id": "syn-map-1",
          "home": 13,
          "away": 7,
          "winner": "home"
        },
        {
          "id": "syn-map-2",
          "home": 8,
          "away": 11,
          "winner": "away"
        },
        {
          "id": "syn-map-3",
          "home": 13,
          "away": 10,
          "winner": "home"
        }
      ],
      "series": {
        "format": "BEST_OF_3",
        "homeWins": 2,
        "awayWins": 1,
        "winner": "home"
      },
      "half": {
        "home": 0,
        "away": 0
      },
      "markets": [
        {
          "id": "syn-map-1-home",
          "result": "YES",
          "book": "b52",
          "quote": {
            "bestBid": "0.5800",
            "bestAsk": "0.6100",
            "spread": "0.0300",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.5950",
            "maxMidpointSpread": 0.1
          }
        },
        {
          "id": "syn-series-home",
          "result": "YES",
          "book": "b53",
          "quote": {
            "bestBid": "0.6300",
            "bestAsk": "0.6600",
            "spread": "0.0300",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.6450",
            "maxMidpointSpread": 0.1
          }
        },
        {
          "id": "syn-half-home-lead",
          "result": "NO",
          "book": "b54",
          "quote": {
            "bestBid": "0.2200",
            "bestAsk": "0.2500",
            "spread": "0.0300",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.2350",
            "maxMidpointSpread": 0.1
          }
        }
      ]
    },
    {
      "family": "OUTRIGHT_WINNER",
      "ruleSource": "SYNTHETIC_DEMO",
      "registryEffect": "NONE",
      "providerStatus": "OPEN",
      "isSynthetic": true,
      "probabilityDerived": false,
      "relation": "MUTUALLY_EXCLUSIVE_EXHAUSTIVE",
      "markets": [
        {
          "id": "syn-out-a",
          "result": "NO",
          "book": "b55",
          "quote": {
            "bestBid": "0.2100",
            "bestAsk": "0.2400",
            "spread": "0.0300",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.2250",
            "maxMidpointSpread": 0.1
          }
        },
        {
          "id": "syn-out-b",
          "result": "YES",
          "book": "b56",
          "quote": {
            "bestBid": "0.5000",
            "bestAsk": "0.5400",
            "spread": "0.0400",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.5200",
            "maxMidpointSpread": 0.1
          }
        },
        {
          "id": "syn-out-other",
          "result": "NO",
          "book": "b57",
          "quote": {
            "bestBid": "0.1800",
            "bestAsk": "0.2200",
            "spread": "0.0400",
            "isWideSpread": false,
            "referenceSource": "MIDPOINT",
            "reference": "0.2000",
            "maxMidpointSpread": 0.1
          }
        }
      ],
      "placeholder": {
        "label": "待命名",
        "tradeable": false
      }
    }
  ],
  "orderRules": {
    "fokUnfilled": {
      "trace": "fx-14-fok-fak",
      "case": "fok-reject",
      "type": "FOK",
      "shares": 10,
      "limitCents": 50,
      "bids": [
        {
          "price": "0.4800",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.5000",
          "size": 4
        }
      ],
      "lastTrade": "0.4900",
      "filledShares": 0,
      "cancelledShares": 10,
      "vwap": null,
      "grossCents": 0,
      "code": "FOK_UNFILLED"
    },
    "fokFill": {
      "trace": "fx-14-fok-fak",
      "case": "fok-fill",
      "type": "FOK",
      "shares": 10,
      "limitCents": 50,
      "bids": [
        {
          "price": "0.4400",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.4500",
          "size": 4
        },
        {
          "price": "0.5000",
          "size": 6
        }
      ],
      "lastTrade": "0.4400",
      "filledShares": 10,
      "cancelledShares": 0,
      "vwap": "0.4800",
      "grossCents": 480,
      "code": null
    },
    "fakPartial": {
      "trace": "fx-14-fok-fak",
      "case": "fak-partial",
      "type": "FAK",
      "shares": 10,
      "limitCents": 50,
      "bids": [
        {
          "price": "0.4800",
          "size": 10
        }
      ],
      "asks": [
        {
          "price": "0.5000",
          "size": 4
        }
      ],
      "lastTrade": "0.4900",
      "filledShares": 4,
      "cancelledShares": 6,
      "vwap": "0.5000",
      "grossCents": 200,
      "code": null
    },
    "rfq": {
      "product": 0.12,
      "buyPriceCents": 18,
      "sellPriceCents": 22,
      "ttlMs": 15000,
      "officialAcceptWindowMs": 10000,
      "expired": {
        "trace": "fx-12-combo-half-leg",
        "quoteId": "q-expire",
        "atMs": 15000,
        "code": "QUOTE_EXPIRED"
      },
      "conflict": {
        "trace": "fx-12-combo-half-leg",
        "code": "COMBO_LEG_CONFLICT",
        "legs": [
          {
            "market": "match-1",
            "outcome": "home"
          },
          {
            "market": "match-1",
            "outcome": "away"
          }
        ]
      },
      "sell": {
        "trace": "rfq-sell",
        "case": "sell-expire-then-fill"
      },
      "half": {
        "trace": "fx-12-combo-half-leg",
        "sets": 10,
        "legPayouts": [
          1,
          0.5,
          1
        ],
        "payoutPerSetCents": 50,
        "creditCents": 500
      },
      "voidLeg": {
        "trace": "fx-13-combo-void-leg",
        "sets": 10,
        "voidLeg": "leg-b",
        "legPayouts": [
          1,
          "VOID_REMOVED",
          1
        ],
        "payoutPerSetCents": 100,
        "creditCents": 1000
      }
    }
  },
  "registryBoundary": {
    "providerIds": 309,
    "providerStatus": "OPEN",
    "familyMapped": 0,
    "sportsEvaluatorSource": "SYNTHETIC_DEMO",
    "writesRegistry": false
  }
}
```
