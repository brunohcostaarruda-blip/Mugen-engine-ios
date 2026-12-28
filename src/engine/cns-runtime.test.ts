import { describe, expect, it } from "vitest";
import { parseCns } from "./cns";
import { CnsRuntime, type CnsRuntimeContext } from "./cns-runtime";

const initial = (): CnsRuntimeContext => ({
  stateNo: 0, stateTime: 0, animation: 0, x: 0, y: 0,
  velocityX: 0, velocityY: 0, life: 1000, power: 0, control: true
});

describe("CNS runtime subset", () => {
  it("runs state entry metadata and time-triggered animation/velocity controllers", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S", "anim = 0",
      "[State 0, Walk]", "type = ChangeAnim", "trigger1 = time = 0", "value = 20",
      "[State 0, Speed]", "type = VelSet", "trigger1 = time = 0", "x = 3", "y = -1"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.animation).toBe(20);
    expect(step.context.velocityX).toBe(3);
    expect(step.context.velocityY).toBe(-1);
  });

  it("changes state when a supported trigger becomes true", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Go]", "type = ChangeState", "trigger1 = time >= 1", "value = 1",
      "[Statedef 1]", "type = C", "anim = 5", "velset = 0, 0"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const firstFrame = runtime.tick(runtime.start(initial(), 0).context);
    const step = runtime.tick(firstFrame.context);
    expect(step.context.stateNo).toBe(1);
    expect(step.context.stateTime).toBe(0);
    expect(step.context.animation).toBe(5);
  });

  it("supports SelfState as a state transition controller", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Change to own state]", "type = SelfState", "trigger1 = time = 0", "value = 1",
      "[Statedef 1]", "type = S", "anim = 21"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.stateNo).toBe(1);
    expect(step.context.animation).toBe(21);
  });

  it("evaluates the ctrl trigger from the current control flag", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Needs control]", "type = ChangeAnim",
      "trigger1 = ctrl = 1", "value = 9"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const enabled = runtime.tick(runtime.start(initial(), 0).context);
    const disabled = runtime.tick({ ...runtime.start(initial(), 0).context, control: false });
    expect(enabled.context.animation).toBe(9);
    expect(disabled.context.animation).toBe(0);
  });

  it("supports VarSet, VarAdd and variable-based triggers", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Initialize]", "type = VarSet", "trigger1 = time = 0", "v = 0", "value = 2",
      "[State 0, Increment]", "type = VarAdd", "trigger1 = time = 0", "v = 0", "value = 3",
      "[State 0, Conditional animation]", "type = ChangeAnim", "trigger1 = var(0) = 5", "value = 15"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.vars?.[0]).toBe(5);
    expect(step.context.animation).toBe(15);
    expect(step.events.some(event => event.type === "variable")).toBe(true);
  });

  it("supports FVarSet and FVarAdd in numeric expressions", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Set fraction]", "type = FVarSet", "trigger1 = time = 0", "v = 2", "value = 1.25",
      "[State 0, Add fraction]", "type = FVarAdd", "trigger1 = time = 0", "v = 2", "value = 0.5",
      "[State 0, Read fraction]", "type = ChangeAnim", "trigger1 = fvar(2) = 1.75", "value = 17"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.fvars?.[2]).toBe(1.75);
    expect(step.context.animation).toBe(17);
  });

  it("applies statedef ctrl metadata and ChangeState ctrl overrides", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S", "ctrl = 1",
      "[State 0, Lock control]", "type = ChangeState", "trigger1 = time = 0", "value = 1", "ctrl = 0",
      "[Statedef 1]", "type = S", "ctrl = 1"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.stateNo).toBe(1);
    expect(step.context.control).toBe(false);
    const entered = runtime.start(initial(), 1);
    expect(entered.context.control).toBe(true);
  });

  it("does not allow LifeAdd to reduce life below zero", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Lethal damage]", "type = LifeAdd", "trigger1 = time = 0", "value = -5000"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.life).toBe(0);
  });

  it("supports LifeSet and PowerSet with safe bounds", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Set life]", "type = LifeSet", "trigger1 = time = 0", "value = -25",
      "[State 0, Set power]", "type = PowerSet", "trigger1 = time = 0", "value = 4000"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.life).toBe(0);
    expect(step.context.power).toBe(3000);
  });


  it("evaluates native AILevel triggers for CPU-controlled fighters", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, CPU only]", "type = ChangeAnim",
      "trigger1 = AILevel >= 5", "value = 55"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const human = runtime.tick(runtime.start(initial(), 0).context);
    const cpu = runtime.tick({ ...runtime.start(initial(), 0).context, aiLevel: 5 });
    expect(human.context.animation).toBe(0);
    expect(cpu.context.animation).toBe(55);
    expect(cpu.unsupported).toEqual([]);
  });

  it("clamps AILevel to the MUGEN 0-8 range", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, High AI]", "type = ChangeAnim",
      "trigger1 = AILevel = 8", "value = 88"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({ ...runtime.start(initial(), 0).context, aiLevel: 99 });
    expect(step.context.animation).toBe(88);
  });

  it("supports the Alive trigger from the fighter life value", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Alive]", "type = ChangeAnim",
      "trigger1 = Alive = 1", "value = 41",
      "[State 0, Defeated]", "type = ChangeAnim",
      "trigger1 = Alive = 0", "value = 42"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const alive = runtime.tick(runtime.start(initial(), 0).context);
    const defeated = runtime.tick({ ...runtime.start(initial(), 0).context, life: 0 });
    expect(alive.context.animation).toBe(41);
    expect(defeated.context.animation).toBe(42);
    expect(alive.unsupported).toEqual([]);
    expect(defeated.unsupported).toEqual([]);
  });

  it("supports MoveContact, MoveHit and MoveGuarded contact triggers", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S", "movetype = A",
      "[State 0, Contact]", "type = ChangeAnim",
      "trigger1 = MoveContact = 1 && MoveHit = 1", "value = 31",
      "[State 0, Guarded]", "type = ChangeAnim",
      "trigger1 = MoveGuarded = 1", "value = 32"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const hit = runtime.tick({ ...runtime.start(initial(), 0).context, moveContact: true, moveHit: true });
    const guarded = runtime.tick({ ...runtime.start(initial(), 0).context, moveContact: true, moveGuarded: true });
    expect(hit.context.animation).toBe(31);
    expect(guarded.context.animation).toBe(32);
    expect(hit.unsupported).toEqual([]);
    expect(guarded.unsupported).toEqual([]);
  });

  it("supports StateType and MoveType enum triggers and updates them on state changes", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S", "movetype = I",
      "[State 0, Grounded idle]", "type = ChangeAnim",
      "trigger1 = statetype = S && movetype = I", "value = 11",
      "[State 0, Switch to attack]", "type = ChangeState",
      "trigger1 = time = 0", "value = 200",
      "[Statedef 200]", "type = A", "movetype = A", "anim = 200"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.stateNo).toBe(200);
    expect(step.context.stateType).toBe("A");
    expect(step.context.moveType).toBe("A");
    expect(step.unsupported).toEqual([]);
  });

  it("resolves numeric const(data.*) values from parsed CNS data sections", () => {
    const doc = parseCns([
      "[Data]", "life = 1200", "attack = 100",
      "[Statedef 0]", "type = S",
      "[State 0, Scale damage]", "type = LifeAdd",
      "trigger1 = time = 0", "value = const(data.attack) / 2"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.life).toBe(1050);
    expect(step.unsupported).toEqual([]);
  });


  it("supports MUGEN math functions inside trigger and controller expressions", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Math]", "type = ChangeAnim",
      "trigger1 = abs(-5) = 5 && floor(2.9) = 2 && ceil(2.1) = 3",
      "value = sqrt(81) + sin(0)"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.animation).toBe(9);
    expect(step.unsupported).toEqual([]);
  });

  it("supports nested functions and ifelse conditional values", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Conditional]", "type = ChangeAnim",
      "trigger1 = ifelse(life > 500, abs(-3), 0) = 3",
      "value = ifelse(power = 0, floor(8.8), 99)"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.animation).toBe(8);
    expect(step.unsupported).toEqual([]);
  });

  it("rejects invalid math domains and wrong function arity safely", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Invalid domain]", "type = ChangeAnim",
      "trigger1 = sqrt(-1) = 0", "value = 99",
      "[State 0, Wrong arity]", "type = ChangeAnim",
      "trigger1 = abs(1, 2) = 1", "value = 88"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.animation).toBe(0);
    expect(step.unsupported.length).toBeGreaterThan(0);
  });

  it("does not execute unsupported expressions", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Unsupported]", "type = ChangeAnim", "trigger1 = animelem = 2", "value = 7"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.animation).toBe(0);
    expect(step.unsupported.some(message => message.includes("animelem"))).toBe(true);
  });

  it("evaluates recurring LifeAdd and one-time position/control triggers", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Life]", "type = LifeAdd", "trigger1 = 1", "value = -10",
      "[State 0, Position]", "type = PosSet", "trigger1 = time = 0", "x = 12", "y = 24",
      "[State 0, Control]", "type = CtrlSet", "trigger1 = time = 0", "value = 0"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const first = runtime.tick(runtime.start(initial(), 0).context);
    const second = runtime.tick(first.context);
    expect(first.context.life).toBe(990);
    expect(second.context.life).toBe(980);
    expect(first.context.x).toBe(12);
    expect(second.context.x).toBe(12);
    expect(first.context.control).toBe(false);
  });

  it("applies LifeSet and PowerSet with engine bounds", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Set life]", "type = LifeSet", "trigger1 = time = 0", "value = -25",
      "[State 0, Set power]", "type = PowerSet", "trigger1 = time = 0", "value = 5000"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.life).toBe(0);
    expect(step.context.power).toBe(3000);
    expect(step.events).toContainEqual({ type: "life", value: 0 });
    expect(step.events).toContainEqual({ type: "power", value: 3000 });
    expect(step.unsupported).toEqual([]);
  });

  it("supports integer and floating variable arithmetic independently", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Set counter]", "type = VarSet", "trigger1 = time = 0", "v = 2", "value = 7",
      "[State 0, Add counter]", "type = VarAdd", "trigger1 = time = 0", "v = 2", "value = 5",
      "[State 0, Set float]", "type = FVarSet", "trigger1 = time = 0", "v = 3", "value = 1.25",
      "[State 0, Add float]", "type = FVarAdd", "trigger1 = time = 0", "v = 3", "value = 0.5"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.vars?.[2]).toBe(12);
    expect(step.context.fvars?.[3]).toBe(1.75);
    expect(step.events).toContainEqual({ type: "variable", value: [2, 12] });
    expect(step.events).toContainEqual({ type: "fvariable", value: [3, 1.75] });
    expect(step.unsupported).toEqual([]);
  });

  it("requires an explicit variable index instead of treating value as the index", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Missing variable index]", "type = VarSet",
      "trigger1 = time = 0", "value = 3"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.vars).toBeUndefined();
    expect(step.unsupported).toContain("VarSet com índice/value inválido.");
  });

  it("rejects non-finite existing variable values during addition", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Add to invalid variable]", "type = FVarAdd",
      "trigger1 = time = 0", "v = 3", "value = 1"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start({ ...initial(), fvars: [0, 0, 0, Number.POSITIVE_INFINITY] }, 0).context);
    expect(step.context.fvars?.[3]).toBe(Number.POSITIVE_INFINITY);
    expect(step.unsupported).toContain("FVarAdd produziu valor inválido.");
  });

  it("multiplies velocity axes independently through VelMul", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Slow horizontal motion]", "type = VelMul",
      "trigger1 = time = 0", "x = 0.5"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start({ ...initial(), velocityX: 8, velocityY: -4 }, 0).context);
    expect(step.context.velocityX).toBe(4);
    expect(step.context.velocityY).toBe(-4);
    expect(step.events).toContainEqual({ type: "velocity", value: [4, -4] });
    expect(step.unsupported).toEqual([]);
  });

  it("rejects invalid VelMul factors without corrupting velocity", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Invalid multiplier]", "type = VelMul",
      "trigger1 = time = 0", "x = unknown"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start({ ...initial(), velocityX: 8, velocityY: -4 }, 0).context);
    expect(step.context.velocityX).toBe(8);
    expect(step.context.velocityY).toBe(-4);
    expect(step.unsupported).toContain("VelMul contém fator x/y inválido.");
  });

  it("adds velocity and position through VelAdd and PosAdd", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S", "velset = 1, 2",
      "[State 0, Add velocity]", "type = VelAdd", "trigger1 = time = 0", "x = 3", "y = -1",
      "[State 0, Add position]", "type = PosAdd", "trigger1 = time = 0", "x = 10", "y = 20"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const started = runtime.start({ ...initial(), velocityX: 1, velocityY: 2 }, 0);
    const step = runtime.tick(started.context);
    expect(step.context.velocityX).toBe(4);
    expect(step.context.velocityY).toBe(1);
    expect(step.context.x).toBe(10);
    expect(step.context.y).toBe(20);
  });

  it("keeps state time at zero when a controller re-enters the same state", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Re-enter]", "type = ChangeState", "trigger1 = time = 0", "value = 0"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.stateNo).toBe(0);
    expect(step.context.stateTime).toBe(0);
  });

  it("evaluates arithmetic, parentheses and logical trigger expressions", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Combined]", "type = ChangeAnim",
      "trigger1 = (time + 1) >= 1 && life > 500", "value = 12 - 2 * 3"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.animation).toBe(6);
    expect(step.unsupported).toEqual([]);
  });


  it("evaluates P2BodyDist X and Y from the live opponent-relative context", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Close opponent]", "type = ChangeAnim",
      "trigger1 = p2bodydist x <= 45 && p2bodydist y = -12", "value = 77"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const near = runtime.tick({ ...runtime.start(initial(), 0).context, p2BodyDistX: 40, p2BodyDistY: -12 });
    const far = runtime.tick({ ...runtime.start(initial(), 0).context, p2BodyDistX: 60, p2BodyDistY: -12 });
    expect(near.context.animation).toBe(77);
    expect(far.context.animation).toBe(0);
    expect(near.unsupported).toEqual([]);
  });

  it("evaluates P2Dist X and Y as facing-relative origin distances", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Opponent origin]", "type = ChangeAnim",
      "trigger1 = p2dist x = 120 && p2dist y = -24", "value = 78"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const toward = runtime.tick({
      ...runtime.start(initial(), 0).context,
      p2DistX: 120,
      p2DistY: -24
    });
    const away = runtime.tick({
      ...runtime.start(initial(), 0).context,
      p2DistX: -120,
      p2DistY: -24
    });
    expect(toward.context.animation).toBe(78);
    expect(away.context.animation).toBe(0);
    expect(toward.unsupported).toEqual([]);
  });

  it("defaults missing P2BodyDist values to zero", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Zero distance]", "type = ChangeAnim",
      "trigger1 = p2bodydist x = 0", "value = 8"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    expect(runtime.tick(runtime.start(initial(), 0).context).context.animation).toBe(8);
  });

  it("rejects unknown identifiers and malformed expressions safely", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Unknown]", "type = ChangeAnim", "trigger1 = enemynear, stateno = 500", "value = 7"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.animation).toBe(0);
    expect(step.unsupported.length).toBeGreaterThan(0);
  });

  it("emits HitDef data when its trigger is active", () => {
    const doc = parseCns([
      "[Statedef 200]", "type = S", "movetype = A",
      "[State 200, Basic attack]", "type = HitDef", "trigger1 = time = 0",
      "attr = S, NA", "damage = 45, 8", "pausetime = 10, 8",
      "hitflag = MAF", "guardflag = MA", "priority = 4"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 200).context);
    const hit = step.events.find(event => event.type === "hitdef");
    expect(hit?.value).toMatchObject({
      attr: "S, NA", damage: "45, 8", pausetime: "10, 8",
      hitflag: "MAF", guardflag: "MA", priority: "4"
    });
  });

  it("runs global State -1 command triggers before the current state", () => {
    const doc = parseCns([
      "[Statedef -1]", "type = S",
      "[State -1, Special]", "type = ChangeState",
      "triggerall = command = \"Hadouken\"", "trigger1 = 1", "value = 300",
      "[Statedef 0]", "type = S", "anim = 0",
      "[Statedef 300]", "type = S", "anim = 300"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const started = runtime.start(initial(), 0).context;
    const step = runtime.tick({ ...started, command: "Hadouken" });
    expect(step.context.stateNo).toBe(300);
    expect(step.context.animation).toBe(300);
    expect(step.context.command).toBeUndefined();
  });

  it("executes Turn by reversing the fighter facing", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Face opponent]", "type = Turn", "trigger1 = time = 0"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const started = { ...runtime.start(initial(), 0).context, facing: 1 };
    const step = runtime.tick(started);
    expect(step.context.facing).toBe(-1);
    expect(step.events).toContainEqual({ type: "facing", value: -1 });
  });

  it("supports opponent life, state, control and facing triggers", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Opponent check]", "type = ChangeState",
      "triggerall = p2life < 500", "triggerall = p2stateno = 20",
      "triggerall = p2statetype = A", "triggerall = p2movetype = A",
      "triggerall = p2ctrl = 1", "triggerall = facing = -1",
      "trigger1 = p2facing = 1", "value = 7",
      "[Statedef 7]", "type = A", "anim = 70"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const context = {
      ...runtime.start(initial(), 0).context,
      p2Life: 400, p2StateNo: 20, p2StateType: "A",
      p2MoveType: "A", p2Control: true, facing: -1, p2Facing: 1
    };
    const step = runtime.tick(context);
    expect(step.context.stateNo).toBe(7);
    expect(step.context.animation).toBe(70);
  });

  it("does not run global command controllers without a matching input", () => {
    const doc = parseCns([
      "[Statedef -1]", "type = S",
      "[State -1, Special]", "type = ChangeState",
      "triggerall = command = \"Hadouken\"", "trigger1 = 1", "value = 300",
      "[Statedef 0]", "type = S"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.stateNo).toBe(0);
  });
  it("supports PlayerPush enable/disable and its trigger value", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Disable body push]", "type = PlayerPush", "trigger1 = time = 0", "value = 0",
      "[State 0, Verify body push]", "type = ChangeAnim", "trigger1 = PlayerPush = 0", "value = 19"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.playerPush).toBe(false);
    expect(step.context.animation).toBe(19);
    expect(step.events).toContainEqual({ type: "player-push", value: false });
    expect(step.unsupported).toEqual([]);
  });

  it("applies hit velocity only on enabled HitVelSet axes", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Apply horizontal hit velocity]", "type = HitVelSet",
      "trigger1 = time = 0", "x = 1", "y = 0"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start({ ...initial(), velocityX: 2, velocityY: 3, hitVelocityX: -5, hitVelocityY: -8 }, 0).context);
    expect(step.context.velocityX).toBe(-5);
    expect(step.context.velocityY).toBe(3);
    expect(step.events).toContainEqual({ type: "velocity", value: [-5, 3] });
    expect(step.unsupported).toEqual([]);
  });

  it("emits timed HitBy and NotHitBy attribute filters", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Ignore high attacks]", "type = NotHitBy",
      "trigger1 = time = 0", "value = S, NA", "time = 12",
      "[State 0, Accept air projectiles]", "type = HitBy",
      "trigger1 = time = 0", "value = A, HP", "time = 6"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.notHitBy).toBe("S, NA");
    expect(step.context.hitBy).toBe("A, HP");
    expect(step.events).toContainEqual({ type: "hit-filter", value: { kind: "nothitby", value: "S, NA", time: "12" } });
    expect(step.events).toContainEqual({ type: "hit-filter", value: { kind: "hitby", value: "A, HP", time: "6" } });
    expect(step.unsupported).toEqual([]);
  });

  it("rejects malformed HitBy and NotHitBy attributes instead of activating unsafe filters", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Invalid whitelist]", "type = HitBy",
      "trigger1 = time = 0", "value = S,,NA", "time = 12",
      "[State 0, Invalid blacklist]", "type = NotHitBy",
      "trigger1 = time = 0", "value = S, NAX", "time = 12"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.hitBy).toBeUndefined();
    expect(step.context.notHitBy).toBeUndefined();
    expect(step.events.some(event => event.type === "hit-filter")).toBe(false);
    expect(step.unsupported).toContain("HitBy com value de atributo inválido.");
    expect(step.unsupported).toContain("NotHitBy com value de atributo inválido.");
  });

  it("emits HitOverride only for an existing target state", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Counter stance]", "type = HitOverride",
      "trigger1 = time = 0", "attr = S, NA", "stateno = 700", "time = 20",
      "[Statedef 700]", "type = S", "anim = 70"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.events).toContainEqual({ type: "hit-override", value: { attr: "S, NA", stateno: "700", time: "20", slot: "0" } });
    expect(step.unsupported).toEqual([]);
  });

  it("accepts valid HitOverride slots and rejects malformed attributes or out-of-range slots", () => {
    const valid = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Counter stance]", "type = HitOverride",
      "trigger1 = time = 0", "attr = SC, NA, ST", "stateno = 700", "time = 20", "slot = 2",
      "[Statedef 700]", "type = S"
    ].join("\n"));
    const validRuntime = new CnsRuntime([valid]);
    const validStep = validRuntime.tick(validRuntime.start(initial(), 0).context);
    expect(validStep.events).toContainEqual({
      type: "hit-override",
      value: { attr: "SC, NA, ST", stateno: "700", time: "20", slot: "2" }
    });

    for (const [attribute, slot] of [["S,,NA", "0"], ["S, NA", "4"], ["S, NA", "-1"], ["S, NA", "1.5"]]) {
      const invalid = parseCns([
        "[Statedef 0]", "type = S",
        "[State 0, Invalid override]", "type = HitOverride",
        "trigger1 = time = 0", "attr = " + attribute, "stateno = 700", "time = 20", "slot = " + slot,
        "[Statedef 700]", "type = S"
      ].join("\n"));
      const runtime = new CnsRuntime([invalid]);
      const step = runtime.tick(runtime.start(initial(), 0).context);
      expect(step.events.some(event => event.type === "hit-override")).toBe(false);
      expect(step.unsupported.some(message => message.startsWith("HitOverride"))).toBe(true);
    }
  });

  it("reports HitOverride when its target state is missing", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Bad override]", "type = HitOverride",
      "trigger1 = time = 0", "attr = S, NA", "stateno = 999", "time = 20"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.events.some(event => event.type === "hit-override")).toBe(false);
    expect(step.unsupported).toContain("HitOverride requer attr e stateno existente.");
  });

  it("stops processing the previous state after a global ChangeState", () => {
    const doc = parseCns([
      "[Statedef -1]", "type = S",
      "[State -1, Global transition]", "type = ChangeState", "trigger1 = time = 0", "value = 1",
      "[Statedef 0]", "type = S",
      "[State 0, Must not run after transition]", "type = ChangeAnim", "trigger1 = time = 0", "value = 99",
      "[Statedef 1]", "type = C", "anim = 5"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.stateNo).toBe(1);
    expect(step.context.animation).toBe(5);
    expect(step.events.some(event => event.type === "animation-change" && event.value === 99)).toBe(false);
    expect(step.events.some(event => event.type === "state-change" && event.value === 1)).toBe(true);
  });

  it("evaluates MUGEN trigonometric functions in degrees", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Degree math]", "type = ChangeAnim",
      "trigger1 = sin(90) = 1 && cos(180) = -1 && tan(45) > 0.99 && tan(45) < 1.01",
      "triggerall = acos(0) = 90 && asin(1) = 90 && atan(1) = 45",
      "triggerall = atan2(1, 0) = 90",
      "value = 91"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.animation).toBe(91);
    expect(step.unsupported).toEqual([]);
  });

  it("evaluates CtrlSet values from CNS expressions", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Disable control]", "type = CtrlSet",
      "trigger1 = time = 0", "value = ifelse(life > 500, 0, 1)",
      "[State 0, Verify control]", "type = ChangeAnim",
      "trigger1 = ctrl = 0", "value = 44"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.control).toBe(false);
    expect(step.context.animation).toBe(44);
    expect(step.unsupported).toEqual([]);
  });

  it("evaluates ChangeState ctrl expressions", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Change with control]", "type = ChangeState",
      "trigger1 = time = 0", "value = 1", "ctrl = ifelse(power = 0, 1, 0)",
      "[Statedef 1]", "type = S", "ctrl = 0"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.stateNo).toBe(1);
    expect(step.context.control).toBe(true);
    expect(step.unsupported).toEqual([]);
  });

  it("supports VelMul with independent horizontal and vertical factors", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = A",
      "[State 0, Scale velocity]", "type = VelMul",
      "trigger1 = time = 0", "x = 0.5", "y = -2"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({
      ...runtime.start(initial(), 0).context,
      velocityX: 2, velocityY: -3
    });
    expect(step.context.velocityX).toBe(1);
    expect(step.context.velocityY).toBe(6);
    expect(step.events).toContainEqual({ type: "velocity", value: [1, 6] });
    expect(step.unsupported).toEqual([]);
  });

  it("reports VelMul when either factor is missing or invalid", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Invalid scale]", "type = VelMul",
      "trigger1 = time = 0", "x = unsupported_value"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.velocityX).toBe(0);
    expect(step.context.velocityY).toBe(0);
    expect(step.unsupported).toContain("VelMul contém fator x/y inválido.");
  });

  it("uses a unit multiplier for omitted VelMul axes", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = A",
      "[State 0, Horizontal scale only]", "type = VelMul",
      "trigger1 = time = 0", "x = 0.25"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({
      ...runtime.start(initial(), 0).context,
      velocityX: 8, velocityY: -4
    });
    expect(step.context.velocityX).toBe(2);
    expect(step.context.velocityY).toBe(-4);
    expect(step.unsupported).toEqual([]);
  });
  it("evaluates MUGEN min and max functions with multiple arguments", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, MinMax]", "type = VarSet", "trigger1 = time = 0",
      "v = 0", "value = min(9, 4, 7) + max(2, 5, 3)"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.vars?.[0]).toBe(9);
    expect(step.unsupported).toEqual([]);
  });

  it("supports nested min and max expressions and preserves negative values", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Nested]", "type = FVarSet", "trigger1 = time = 0",
      "v = 1", "value = min(max(-8, -3), -5)"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.fvars?.[1]).toBe(-5);
    expect(step.unsupported).toEqual([]);
  });

  it("rejects min and max calls without numeric arguments", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Invalid]", "type = VarSet", "trigger1 = time = 0",
      "v = 0", "value = min(1, unknown)"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.vars?.[0]).toBeUndefined();
    expect(step.unsupported).toContain("VarSet com índice/value inválido.");
  });

  it("evaluates modulo with multiplication precedence", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Modulo]", "type = VarSet", "trigger1 = time = 0",
      "v = 0", "value = 17 % 5 + 2 * 3"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.vars?.[0]).toBe(8);
    expect(step.unsupported).toEqual([]);
  });

  it("supports modulo with negative operands", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Negative modulo]", "type = FVarSet", "trigger1 = time = 0",
      "v = 0", "value = -17 % 5"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.fvars?.[0]).toBe(-2);
    expect(step.unsupported).toEqual([]);
  });

  it("rejects modulo by zero without changing the target variable", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Divide by zero]", "type = VarSet", "trigger1 = time = 0",
      "v = 0", "value = 9 % 0"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.vars?.[0]).toBeUndefined();
    expect(step.unsupported).toContain("VarSet com índice/value inválido.");
  });

  it("exposes PI as a numeric CNS constant", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, PI constant]", "type = ChangeAnim",
      "trigger1 = pi > 3.14 && pi < 3.142",
      "value = floor(pi * 10)"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.animation).toBe(31);
    expect(step.unsupported).toEqual([]);
  });

  it("uses PI in degree-based trigonometric expressions", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, PI trig]", "type = ChangeAnim",
      "trigger1 = sin(90) = 1 && cos(180) = -1",
      "value = floor(pi)"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.animation).toBe(3);
    expect(step.unsupported).toEqual([]);
  });

  it("reads SysVar values without mixing them with normal Var values", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, SysVar]", "type = ChangeAnim",
      "trigger1 = sysvar(2) = 7 && var(2) = 3",
      "value = sysvar(2) + var(2)"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const context = { ...initial(), vars: [0, 0, 3], sysvars: [0, 0, 7] };
    const step = runtime.tick(runtime.start(context, 0).context);
    expect(step.context.animation).toBe(10);
    expect(step.unsupported).toEqual([]);
  });

  it("reads fractional SysFVar values in arithmetic expressions", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, SysFVar]", "type = ChangeAnim",
      "trigger1 = sysfvar(1) > 0.2",
      "value = floor(sysfvar(1) * 10)"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const context = { ...initial(), sysfvars: [0, 0.35] };
    const step = runtime.tick(runtime.start(context, 0).context);
    expect(step.context.animation).toBe(3);
    expect(step.unsupported).toEqual([]);
  });

  it("defaults unset SysVar and SysFVar slots to zero", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Empty system vars]", "type = ChangeAnim",
      "trigger1 = sysvar(59) = 0 && sysfvar(59) = 0",
      "value = 12"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.animation).toBe(12);
    expect(step.unsupported).toEqual([]);
  });

  it("executes SysVarSet and SysVarAdd and exposes the result immediately", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Initialize system var]", "type = SysVarSet", "trigger1 = time = 0", "v = 4", "value = 9",
      "[State 0, Increment system var]", "type = SysVarAdd", "trigger1 = time = 0", "v = 4", "value = 3",
      "[State 0, Read system var]", "type = ChangeAnim", "trigger1 = sysvar(4) = 12", "value = 77"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.sysvars?.[4]).toBe(12);
    expect(step.context.animation).toBe(77);
    expect(step.events.filter(event => event.type === "sysvariable")).toHaveLength(2);
    expect(step.unsupported).toEqual([]);
  });

  it("executes SysFVarSet and SysFVarAdd with decimal values", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Set fractional system var]", "type = SysFVarSet", "trigger1 = time = 0", "v = 2", "value = 0.25",
      "[State 0, Add fractional system var]", "type = SysFVarAdd", "trigger1 = time = 0", "v = 2", "value = 0.5",
      "[State 0, Read fractional system var]", "type = ChangeAnim", "trigger1 = sysfvar(2) = 0.75", "value = 88"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.sysfvars?.[2]).toBeCloseTo(0.75);
    expect(step.context.animation).toBe(88);
    expect(step.events.filter(event => event.type === "sysfvariable")).toHaveLength(2);
    expect(step.unsupported).toEqual([]);
  });

  it("rejects invalid system variable indices without changing the context", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Invalid system var]", "type = SysVarSet", "trigger1 = time = 0", "v = 5", "value = 5"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.sysvars).toBeUndefined();
    expect(step.unsupported).toContain("SysVarSet com índice/value inválido.");
  });

  it("preserves system variables when entering another CNS state", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Save system value]", "type = SysVarSet", "trigger1 = time = 0", "v = 1", "value = 42",
      "[Statedef 1]", "type = S",
      "[State 1, Read saved value]", "type = ChangeAnim", "trigger1 = sysvar(1) = 42", "value = 99"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const initialized = runtime.tick(runtime.start(initial(), 0).context);
    const entered = runtime.start(initialized.context, 1);
    const step = runtime.tick(entered.context);
    expect(step.context.sysvars?.[1]).toBe(42);
    expect(step.context.animation).toBe(99);
    expect(step.unsupported).toEqual([]);
  });

  it("accepts the highest valid MUGEN system variable index", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Last system var]", "type = SysVarSet", "trigger1 = time = 0", "v = 4", "value = 17",
      "[State 0, Verify last system var]", "type = ChangeAnim", "trigger1 = sysvar(4) = 17", "value = 100"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.sysvars?.[4]).toBe(17);
    expect(step.context.animation).toBe(100);
    expect(step.unsupported).toEqual([]);
  });

  it("matches quoted command names in CNS triggers", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Special command]", "type = ChangeAnim",
      'trigger1 = command = "special_move"', "value = 123"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({ ...runtime.start(initial(), 0).context, command: "special_move" });
    expect(step.context.animation).toBe(123);
    expect(step.unsupported).toEqual([]);
  });

  it("does not match a different quoted command name", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Other command]", "type = ChangeAnim",
      'trigger1 = command = "special_move"', "value = 123"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({ ...runtime.start(initial(), 0).context, command: "basic_attack" });
    expect(step.context.animation).toBe(0);
    expect(step.unsupported).toEqual([]);
  });

  it("supports single-quoted command trigger values", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Single quoted command]", "type = ChangeAnim",
      "trigger1 = command = 'guard_hold'", "value = 124"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({ ...runtime.start(initial(), 0).context, command: "guard_hold" });
    expect(step.context.animation).toBe(124);
    expect(step.unsupported).toEqual([]);
  });

  it("supports AnimElem trigger for the current AIR element", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Second element]", "type = ChangeAnim",
      "trigger1 = AnimElem(2)", "value = 222"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({ ...runtime.start(initial(), 0).context, animationElement: 2 });
    expect(step.context.animation).toBe(222);
    expect(step.unsupported).toEqual([]);
  });

  it("supports AnimElemTime relative to an element start", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Timed element]", "type = ChangeAnim",
      "trigger1 = AnimElemTime(2) = 3", "value = 223"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({
      ...runtime.start(initial(), 0).context,
      animationElement: 3,
      animationTime: 13,
      animationElementStarts: [0, 10, 15]
    });
    expect(step.context.animation).toBe(223);
    expect(step.unsupported).toEqual([]);
  });

  it("returns a negative AnimElemTime before the requested element", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Before element]", "type = ChangeAnim",
      "trigger1 = AnimElemTime(3) = -4", "value = 224"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({
      ...runtime.start(initial(), 0).context,
      animationElement: 2,
      animationTime: 6,
      animationElementStarts: [0, 10, 10]
    });
    expect(step.context.animation).toBe(224);
    expect(step.unsupported).toEqual([]);
  });

  it("supports AnimTime for a finite, non-looping animation", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Near animation end]", "type = ChangeAnim",
      "trigger1 = AnimTime = 4", "value = 225"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({ ...runtime.start(initial(), 0).context, animationTimeRemaining: 4 });
    expect(step.context.animation).toBe(225);
    expect(step.unsupported).toEqual([]);
  });

  it("supports AnimTime comparisons while an animation has time remaining", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Animation still playing]", "type = ChangeAnim",
      "trigger1 = AnimTime > 0", "value = 226"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({ ...runtime.start(initial(), 0).context, animationTimeRemaining: 12 });
    expect(step.context.animation).toBe(226);
    expect(step.unsupported).toEqual([]);
  });

  it("uses negative AnimTime for looping or indefinite animations", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Looping animation]", "type = ChangeAnim",
      "trigger1 = AnimTime < 0", "value = 227"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({ ...runtime.start(initial(), 0).context, animationTimeRemaining: -1 });
    expect(step.context.animation).toBe(227);
    expect(step.unsupported).toEqual([]);
  });

  it("starts ChangeAnim at the requested AIR element", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Start at element three]", "type = ChangeAnim",
      "trigger1 = time = 0", "value = 20", "elem = 3"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), 0).context);
    expect(step.context.animation).toBe(20);
    expect(step.events.find(event => event.type === "animation-change")?.value).toEqual({ action: 20, elem: 3 });
    expect(step.unsupported).toEqual([]);
  });

  it("rejects non-positive or fractional ChangeAnim elements", () => {
    for (const elem of ["0", "1.5", "-2"]) {
      const doc = parseCns([
        "[Statedef 0]", "type = S",
        "[State 0, Invalid element]", "type = ChangeAnim",
        "trigger1 = time = 0", "value = 20", "elem = " + elem
      ].join("\n"));
      const runtime = new CnsRuntime([doc]);
      const step = runtime.tick(runtime.start(initial(), 0).context);
      expect(step.context.animation).toBe(0);
      expect(step.unsupported).toContain("ChangeAnim com elem inválido; esperado índice inteiro a partir de 1.");
    }
  });

  it("supports GameTime using the global simulation frame", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Global frame]", "type = ChangeAnim",
      "trigger1 = GameTime = 120", "value = 228"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({ ...runtime.start(initial(), 0).context, gameTime: 120 });
    expect(step.context.animation).toBe(228);
    expect(step.unsupported).toEqual([]);
  });

  it("supports AnimElem shorthand trigger with an element time comparison", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Element timing shorthand]", "type = ChangeAnim",
      "trigger1 = AnimElem = 2, >= 3", "value = 229"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({
      ...runtime.start(initial(), 0).context,
      animationElement: 2, animationTime: 13,
      animationElementStarts: [0, 10, 20]
    });
    expect(step.context.animation).toBe(229);
    expect(step.unsupported).toEqual([]);
  });

  it("supports the final AIR element through AnimElem(-1)", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Last element]", "type = ChangeAnim",
      "trigger1 = AnimElem(-1)", "value = 230"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({
      ...runtime.start(initial(), 0).context,
      animationElement: 3, animationElementStarts: [0, 5, 10]
    });
    expect(step.context.animation).toBe(230);
    expect(step.unsupported).toEqual([]);
  });

  it("supports AnimElemTime(-1) for the final AIR element", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Last element time]", "type = ChangeAnim",
      "trigger1 = AnimElemTime(-1) = 2", "value = 231"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({
      ...runtime.start(initial(), 0).context,
      animationElement: 3, animationTime: 12,
      animationElementStarts: [0, 5, 10]
    });
    expect(step.context.animation).toBe(231);
    expect(step.unsupported).toEqual([]);
  });


  it("executes State -1 controllers only once when -1 is also active", () => {
    const doc = parseCns([
      "[Statedef -1]", "type = S",
      "[State -1, Global counter]", "type = VarAdd",
      "trigger1 = 1", "v = 0", "value = 1"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick(runtime.start(initial(), -1).context);
    expect(step.context.vars?.[0]).toBe(1);
    expect(step.unsupported).toEqual([]);
  });
  it("supports TargetLifeAdd against the single confirmed target", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Damage target]", "type = TargetLifeAdd", "trigger1 = time = 0", "value = -125"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const noTarget = runtime.tick(runtime.start(initial(), 0).context);
    expect(noTarget.context.targetLife).toBeUndefined();
    expect(noTarget.unsupported).toContain("TargetLifeAdd sem alvo confirmado.");
    const withTarget = runtime.tick({ ...runtime.start(initial(), 0).context, targetCount: 1, targetLife: 500 });
    expect(withTarget.context.targetLife).toBe(375);
    expect(withTarget.events).toContainEqual({ type: "target-life", value: { life: 375 } });
    expect(withTarget.unsupported).toEqual([]);
  });

  it("supports absolute TargetLifeAdd and respects kill = 0", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Set target life]", "type = TargetLifeAdd", "trigger1 = NumTarget = 1",
      "value = 0", "absolute = 1", "kill = 0"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({ ...runtime.start(initial(), 0).context, targetCount: 1, targetLife: 300 });
    expect(step.context.targetLife).toBe(1);
    expect(step.events).toContainEqual({ type: "target-life", value: { life: 1 } });
  });

  it("emits TargetState for the confirmed target and validates control", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Force target state]", "type = TargetState", "trigger1 = NumTarget > 0",
      "value = 5000", "ctrl = 0"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({ ...runtime.start(initial(), 0).context, targetCount: 1, targetLife: 1000 });
    expect(step.context.targetStateNo).toBe(5000);
    expect(step.events).toContainEqual({ type: "target-state", value: { stateNo: 5000, control: 0 } });
    expect(step.unsupported).toEqual([]);
  });

  it("reports unsupported target IDs instead of applying them to the wrong fighter", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, ID-specific target]", "type = TargetLifeAdd", "trigger1 = NumTarget > 0",
      "value = -10", "id = 7"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({ ...runtime.start(initial(), 0).context, targetCount: 1, targetLife: 500 });
    expect(step.context.targetLife).toBe(500);
    expect(step.unsupported).toContain("TargetLifeAdd com ID não suportado pelo modelo de alvo único.");
  });

  it("rejects TargetState IDs rather than applying a state to an ambiguous target", () => {
    const doc = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, ID-specific target state]", "type = TargetState",
      "trigger1 = NumTarget > 0", "value = 5000", "id = 12"
    ].join("\n"));
    const runtime = new CnsRuntime([doc]);
    const step = runtime.tick({ ...runtime.start(initial(), 0).context, targetCount: 1, targetLife: 900 });
    expect(step.events.some(event => event.type === "target-state")).toBe(false);
    expect(step.unsupported).toContain("TargetState com ID não suportado pelo modelo de alvo único.");
  });

});
