"""Synthetic design checks only. Run with Python 3. No network or wallet."""
from math import ceil, floor, log, exp
from random import Random

TICK = 1000
B = 1000

def cost(p, x):
    return B * log(1 - p + p * exp(x / B))

def ladder(p, x, side, n):
    # side +1 means maker sells YES, -1 means maker buys YES.
    rounding = ceil if side == 1 else floor
    return [rounding(side * TICK * (cost(p, x + side*i) - cost(p, x + side*(i-1))))
            for i in range(1, n+1)]

def auction(p, x, buys, sells, cap):
    # Prevalidated independent players; lots, no identity or fee handling.
    bids = sorted([(v, True) for v in buys] +
                  [(v, False) for v in ladder(p,x,-1,cap) if v > 0], reverse=True)
    asks = sorted([(v, False) for v in sells] +
                  [(v, True) for v in ladder(p,x,1,cap) if v < TICK])
    k = 0
    for bid, ask in zip(bids, asks):
        if bid[0] < ask[0]:
            break
        k += 1
    if not k:
        return None, 0, 0
    # Ration at a hard depth limit. Unfilled demand cannot set the price
    # after all asks are consumed (and symmetrically for excess supply).
    lo = max(asks[k-1][0], bids[k][0] if k < min(len(bids),len(asks)) else 0)
    hi = min(bids[k-1][0], asks[k][0] if k < min(len(bids),len(asks)) else TICK)
    assert lo <= hi
    mark = round(TICK / (1 + (1-p)/p * exp(-x/B)))
    price = max(lo, min(hi, mark))
    sold = sum(m for _,m in asks[:k])
    bought = sum(not u for _,u in bids[:k])
    assert not (sold and bought)
    delta = sold - bought
    assert price * delta / TICK + 1e-8 >= cost(p,x+delta)-cost(p,x)
    return price, k, delta

if __name__ == '__main__':
    rng = Random(15)
    for p in (.5,.61,.8,.95):
        locked = ceil(TICK * B * log(1/min(p,1-p)))
        print(p, locked/TICK)
        cash, x = locked, 0
        for i in range(2000):
            bids, asks = [rng.choices(range(1,TICK),k=rng.randrange(50)) for _ in range(2)]
            price, k, delta = auction(p,x,bids,asks,25)
            cash += (price or 0) * delta
            x += delta
            assert cash >= max(x,0) * TICK
    for args in [([600]*100,[]),([600]*100,[400]*100),([600]*100,[400]*90),([501]*100,[])]:
        print(len(args[0]),args[0][0],len(args[1]),auction(.5,0,*args,100))
