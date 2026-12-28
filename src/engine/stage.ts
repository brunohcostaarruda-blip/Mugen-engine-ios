/** Original built-in training stage. Coordinates are logical canvas pixels. */
export function drawTrainingStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const horizon = Math.round(height * 0.69);
  const floorTop = horizon;

  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#18243a");
  sky.addColorStop(0.62, "#34445b");
  sky.addColorStop(1, "#bd8d70");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon);

  // Distant sun and layered hills give the stage an original silhouette.
  ctx.fillStyle = "#e9c58d";
  ctx.beginPath();
  ctx.arc(width * 0.77, height * 0.25, height * 0.075, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#29394a";
  ctx.beginPath();
  ctx.moveTo(0, horizon * 0.76);
  ctx.lineTo(width * 0.16, horizon * 0.39);
  ctx.lineTo(width * 0.31, horizon * 0.73);
  ctx.lineTo(width * 0.48, horizon * 0.43);
  ctx.lineTo(width * 0.68, horizon * 0.75);
  ctx.lineTo(width * 0.85, horizon * 0.48);
  ctx.lineTo(width, horizon * 0.72);
  ctx.lineTo(width, horizon);
  ctx.lineTo(0, horizon);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#202d3c";
  ctx.fillRect(0, horizon * 0.77, width, horizon * 0.23);
  ctx.fillStyle = "#526071";
  for (let i = 0; i < 7; i++) {
    const x = i * (width / 6) - width * 0.035;
    const buildingWidth = width * 0.055;
    const buildingHeight = height * (0.11 + (i % 3) * 0.035);
    ctx.fillRect(x, floorTop - buildingHeight, buildingWidth, buildingHeight);
    ctx.fillStyle = "#87909a";
    for (let row = 0; row < 3; row++) {
      ctx.fillRect(x + buildingWidth * 0.22, floorTop - buildingHeight + 8 + row * 11, 4, 5);
      ctx.fillRect(x + buildingWidth * 0.62, floorTop - buildingHeight + 8 + row * 11, 4, 5);
    }
    ctx.fillStyle = "#526071";
  }

  const floor = ctx.createLinearGradient(0, floorTop, 0, height);
  floor.addColorStop(0, "#55515a");
  floor.addColorStop(1, "#242936");
  ctx.fillStyle = floor;
  ctx.fillRect(0, floorTop, width, height - floorTop);

  ctx.strokeStyle = "rgba(218, 205, 184, 0.22)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, floorTop + 1);
  ctx.lineTo(width, floorTop + 1);
  for (let i = -4; i <= 4; i++) {
    ctx.moveTo(width / 2 + i * width * 0.13, floorTop);
    ctx.lineTo(width / 2 + i * width * 0.3, height);
  }
  for (let i = 1; i <= 4; i++) {
    const y = floorTop + (height - floorTop) * (i / 5) ** 1.7;
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  // Foreground trim frames the playable ground without obscuring fighters.
  ctx.fillStyle = "#171d29";
  ctx.fillRect(0, height - 7, width, 7);
  ctx.fillStyle = "#c1a477";
  ctx.fillRect(0, floorTop, width, 2);
}
