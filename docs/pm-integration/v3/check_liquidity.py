"""Reproduce the proposed market-maker quality checks. Synthetic, no wallet."""
from math import ceil, log
from check_design import B, TICK, auction


def probe(p, size, opposite, cap=100):
    price, volume, exposure = auction(p, 0, [999]*size, [1]*opposite, cap)
    exit_price, exited, change = auction(p, exposure, [], [1]*volume, cap)
    assert exited <= volume
    return price, volume, exposure, exit_price, exited, exposure+change


if __name__ == "__main__":
    for p in (.5, .6, .4):
        print("opening", p, "reserve", ceil(B*TICK*log(1/min(p,1-p)))/TICK)
    print("requested opposite price filled maker exit_price exit_filled final_maker")
    for size, opposite in [(10,0),(50,0),(100,0),(100,90),(100,100),(1000,0),(1000,1000)]:
        print(size,opposite,*probe(.5,size,opposite))
    assert probe(.5,100,0) == (525,100,100,500,100,0)
    assert probe(.5,1000,1000)[3:5] == (475,100)
    assert probe(.5,1000,0)[:2] == (525,100)
    assert auction(.5,0,[],[1]*1000,100) == (475,100,-100)
    # A tiny expensive ask can still push the uniform price beyond tolerance.
    # Demonstrate why a separate pre-commit price collar is required.
    candidate = auction(.5,0,[999]*1000,[998],100)
    assert candidate[0] > 530
    print("reject before posting: candidate outside 470..530",candidate)
    x = 0
    for batch in range(1, 7):
        price, filled, delta = auction(.5,x,[999]*100,[],min(100,500-x))
        x += delta
        print("one-way batch",batch,price,filled,x)
    assert x == 500 and filled == 0
