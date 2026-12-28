import { describe, expect, it } from "vitest";
import { CmdRecognizer, parseCmd } from "./cmd";

describe("CMD parser", () => {
  it("reads named motions, repeated command names and timing defaults", () => {
    const source = [
      "[Defaults]", "command.time = 18", "command.buffer.time = 3",
      "[Command]", 'name = "QCF_x"', "command = ~D, DF, F, x",
      "[Command]", 'name = "QCF_y"', "command = ~D, DF, F, y", "time = 22"
    ].join("\n");
    const parsed = parseCmd(source);
    expect(parsed.defaultTime).toBe(18);
    expect(parsed.defaultBufferTime).toBe(3);
    expect(parsed.commands[0]).toMatchObject({ name: "QCF_x", alternatives: [["~D", "DF", "F", "x"]], time: 18, bufferTime: 3 });
    expect(parsed.commands[1].time).toBe(22);
  });
  it("keeps compact semicolon-separated motion alternatives", () => {
    const source = ["[Command]", 'name = "SmashKFUpper"', "command = ~D, DB, B, D, DB, B, x;~F, D, DF, F, D, DF, x"].join("\n");
    const parsed = parseCmd(source);
    expect(parsed.commands[0].alternatives).toHaveLength(2);
    expect(parsed.commands[0].alternatives[1]).toEqual(["~F", "D", "DF", "F", "D", "DF", "x"]);
  });
});

describe("CMD motion recognizer", () => {
  it("matches a quarter-circle sequence in order within the command time", () => {
    const command = parseCmd(["[Command]", "name = QCF", "command = D, DF, F, x", "time = 12"].join("\n")).commands[0];
    const recognizer = new CmdRecognizer();
    ["D", "DF", "F", "x"].forEach((input, index) => recognizer.push(input, index + 1));
    expect(recognizer.hasMatched(command, 4)).toBe(true);
  });

  it("rejects reversed, incomplete and expired motions", () => {
    const command = parseCmd(["[Command]", "name = QCF", "command = D, DF, F, x", "time = 5"].join("\n")).commands[0];
    const reversed = new CmdRecognizer();
    ["x", "F", "DF", "D"].forEach((input, index) => reversed.push(input, index + 1));
    expect(reversed.hasMatched(command, 4)).toBe(false);
    const expired = new CmdRecognizer();
    ["D", "DF", "F", "x"].forEach((input, index) => expired.push(input, index + 1));
    expect(expired.hasMatched(command, 20)).toBe(false);
  });

  it("matches MUGEN directional wildcards such as $D and $F", () => {
    const command = parseCmd(["[Command]", "name = DownForward", "command = $D, $F, x"].join("\n")).commands[0];
    const recognizer = new CmdRecognizer();
    ["DF", "UF", "x"].forEach((input, index) => recognizer.push(input, index + 1));
    expect(recognizer.hasMatched(command, 3)).toBe(true);
  });

  it("matches a slash token only while the input remains held", () => {
    const command = parseCmd(["[Command]", "name = HoldDown", "command = /D, x"].join("\n")).commands[0];
    const held = new CmdRecognizer();
    held.push("D", 1);
    held.push("x", 2);
    expect(held.hasMatched(command, 2)).toBe(true);
    held.pushRelease("D", 3);
    expect(held.hasMatched(command, 3)).toBe(false);
  });

  it("supports a numeric minimum hold duration such as /3D", () => {
    const command = parseCmd(["[Command]", "name = HoldThree", "command = /3D, x"].join("\n")).commands[0];
    const recognizer = new CmdRecognizer();
    recognizer.push("D", 1);
    recognizer.push("x", 4);
    expect(recognizer.hasMatched(command, 4)).toBe(true);
    recognizer.clear();
    recognizer.push("D", 1);
    recognizer.push("x", 3);
    expect(recognizer.hasMatched(command, 3)).toBe(false);
  });

  it("keeps semicolon-separated command alternatives", () => {
    const command = parseCmd(["[Command]", "name = TwoWays", "command = F, x;B, x"].join("\n")).commands[0];
    expect(command.alternatives).toEqual([["F", "x"], ["B", "x"]]);
  });

  it("honors command buffer.time after the final input", () => {
    const command = parseCmd([
      "[Defaults]", "command.buffer.time = 2",
      "[Command]", "name = Buffered", "command = F, x"
    ].join("\n")).commands[0];
    const recognizer = new CmdRecognizer();
    recognizer.push("F", 1);
    recognizer.push("x", 2);
    expect(recognizer.hasMatched(command, 4)).toBe(true);
    expect(recognizer.hasMatched(command, 5)).toBe(false);
  });

  it("matches MUGEN release tokens when a key is released", () => {
    const command = parseCmd(["[Command]", "name = ReleaseQCF", "command = ~D, DF, F, x"].join("\n")).commands[0];
    const recognizer = new CmdRecognizer();
    recognizer.pushRelease("D", 1);
    recognizer.push("DF", 2);
    recognizer.push("F", 3);
    recognizer.push("x", 4);
    expect(recognizer.hasMatched(command, 4)).toBe(true);
  });

  it("supports alternative command sequences and independent histories", () => {
    const command = parseCmd(["[Command]", "name = Double", "command = F, x;B, x"].join("\n")).commands[0];
    const recognizer = new CmdRecognizer();
    recognizer.push("B", 1);
    recognizer.push("x", 2);
    expect(recognizer.hasMatched(command, 2)).toBe(true);
    recognizer.clear();
    expect(recognizer.hasMatched(command, 2)).toBe(false);
  });
});
