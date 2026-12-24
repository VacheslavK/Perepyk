const fs = require("node:fs");
const assert = require("node:assert/strict");
const vm = require("node:vm");

const source = fs.readFileSync("app/src/main/assets/business-mode.js", "utf8");
function extractFunction(name) {
  const marker = "function " + name + "(";
  const start = source.indexOf(marker);
  assert.ok(start >= 0, "Missing function " + name);
  const brace = source.indexOf("{", start);
  let depth = 0, quote = null, escaped = false;
  for (let i = brace; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "\`") { quote = ch; continue; }
    if (ch === "{") depth++;
    if (ch === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error("Unclosed function " + name);
}
const code = ["roundLoanMoney","loanAccountingDiscount","normalizeLoanSchedule","processLoanPayments"]
  .map(extractFunction).join("\n");
function makeLoan() {
  const base = 1_000_000;
  return { id:"loan-1", borrower:"personal", principal:25000, remaining:25000,
    annualRate:0.19, months:12, monthlyPayment:2303.91, nextPaymentAt:base+30*86400000,
    scheduledRemaining:25000, installmentsProcessed:0, arrears:0, arrearsPrincipal:0,
    arrearsInterest:0, arrearsPenalty:0, missedPayments:0, status:"active", createdAt:base };
}
function runScenario(balance) {
  let walletBalance = balance, saved = 0, id = 0;
  const context = {
    state:{loans:[makeLoan()],accounts:{RUB:balance},companyAccounts:{RUB:0},ledger:[],creditScore:650},
    window:{PerepykPlayerWallet:{
      getBalance:()=>walletBalance,
      charge:(amount)=>{if(!Number.isFinite(amount)||amount>walletBalance)return false;walletBalance=Math.round((walletBalance-amount)*100)/100;return true;},
      credit:(amount)=>{walletBalance=Math.round((walletBalance+amount)*100)/100;return true;}
    }},
    employeeDepartmentFactor:()=>0,
    syncPersonalWalletBalance:()=>{context.state.accounts.RUB=walletBalance;},
    nextRecordId:()=>String(++id),
    save:()=>{saved++;return true;},
    roundLoanMoney:undefined
  };
  vm.createContext(context);
  vm.runInContext(code,context);
  return {context,get balance(){return walletBalance},get saved(){return saved}};
}
const month=30*86400000,base=1_000_000;

// Two timely instalments reproduce the supplied reference balance.
{
  const sim=runScenario(10000),loan=sim.context.state.loans[0];
  sim.context.processLoanPayments(base+month);
  sim.context.processLoanPayments(base+2*month);
  assert.equal(loan.remaining,21153.63);
  assert.equal(loan.arrears,0);
  assert.equal(sim.balance,5392.18);
}
console.log("PASS timely amortization: 25,000 RUB / 19% / 12 months");

// First instalment missed, then both instalments and the one-time 5% penalty are paid.
{
  const sim=runScenario(0),loan=sim.context.state.loans[0];
  sim.context.processLoanPayments(base+month);
  assert.equal(loan.arrearsPrincipal,1908.08);
  assert.equal(loan.arrearsInterest,395.83);
  assert.equal(loan.arrearsPenalty,115.20);
  sim.context.window.PerepykPlayerWallet.credit(5000);
  sim.context.processLoanPayments(base+2*month);
  assert.equal(loan.remaining,21153.63);
  assert.equal(loan.arrears,0);
  assert.equal(loan.missedPayments,0);
  assert.equal(sim.balance,276.98);
}
console.log("PASS missed instalment: principal, interest and penalty settle once");

// Old 5.8 scalar arrears migrate into their original components.
{
  const sim=runScenario(0),loan=sim.context.state.loans[0];
  delete loan.scheduledRemaining; delete loan.installmentsProcessed;
  delete loan.arrearsPrincipal; delete loan.arrearsInterest; delete loan.arrearsPenalty;
  loan.nextPaymentAt=base+2*month;loan.arrears=2419.11;loan.missedPayments=1;
  sim.context.normalizeLoanSchedule(loan);
  assert.equal(loan.arrearsPrincipal,1908.08);
  assert.equal(loan.arrearsInterest,395.83);
  assert.equal(loan.arrearsPenalty,115.20);
  assert.equal(loan.scheduledRemaining,23091.92);
}
console.log("PASS legacy arrears migration");

// Early payoff must not add overdue principal twice.
{
  const sim=runScenario(0),loan=sim.context.state.loans[0];
  sim.context.window.PerepykPlayerWallet.credit(30000);
  loan.arrearsPrincipal=1908.08;loan.arrearsInterest=395.83;loan.arrearsPenalty=115.20;
  loan.arrears=2419.11;loan.status="overdue";
  const repayStart=source.indexOf("function repayLoan(");
  const repayEnd=source.indexOf("\nfunction ",repayStart+10);
  const repay=source.slice(repayStart,repayEnd);
  sim.context.money=(n)=>String(n);
  sim.context.toast=()=>{};
  sim.context.render=()=>{};
  sim.context.save=()=>true;
  vm.runInContext(repay,sim.context);
  sim.context.repayLoan("loan-1");
  assert.equal(sim.balance,4488.97);
  assert.equal(loan.remaining,0);
  assert.equal(loan.status,"closed");
}
console.log("PASS early payoff closes loan without double-counting principal");

assert.ok(source.includes('Math.max(0,Math.round(50000+(score-500)*120-active))'));
assert.ok(source.includes('if(limit<5000||amount>limit)'));
console.log("PASS credit limit has no artificial 5,000 RUB floor");
