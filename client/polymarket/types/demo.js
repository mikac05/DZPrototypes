export const PM_DEMO_PRECISION = Object.freeze({ currency: 2, shares: 8, price: 8, probability: 1, decimalOdds: 2 });
export class DemoLifecycleError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = "DemoLifecycleError";
    }
}
