/**
 * 3 Handcrafted Kawaii Pastel Platformer Worlds
 *
 * Physics guarantees:
 * - Single jump: ~114px high, ~220px wide
 * - Double jump: ~200px high, ~400px wide
 * - Bouncy Heart Spring: ~232px high (+ double jump = ~320px)
 * All platform gaps and heights are generously tuned to feel breezy & joyful!
 */
(function () {
  function heartArc(startX, peakY, count, spacingX, archHeight) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const parabola = 4 * t * (1 - t); // 0 at ends, 1 at center
      out.push({
        x: Math.round(startX + i * spacingX),
        y: Math.round(peakY + archHeight * (1 - parabola)),
      });
    }
    return out;
  }

  window.LOVE_GAME_LEVELS = [
    // =========================================================================
    // WORLD 1: Cotton Candy Meadow (Joyful intro, heart arcs, first springs & cloud bops)
    // =========================================================================
    {
      id: 0,
      theme: {
        skyTop: "#ffa9d5",
        skyMid: "#ffd8ec",
        skyBot: "#fff3df",
        hillBack: "#f7c2e5",
        hillFront: "#b5f0da",
        cloudFill: "#fff8fc",
        cloudShade: "#ffd7ec",
        grassTop: "#8be6c4",
        grassBody: "#f4b9d8",
        hasRainbow: true,
        petals: false,
        stars: false,
      },
      width: 2850,
      height: 760,
      spawn: { x: 90, y: 490 },
      platforms: [
        // Starting meadow
        { x: 0, y: 560, w: 420, h: 200, type: "meadow" },
        // First gentle cloud hop
        { x: 500, y: 500, w: 170, h: 36, type: "cloud" },
        { x: 740, y: 440, w: 185, h: 36, type: "cloud" },
        // Mid meadow with first Grumpy Raincloud to bop!
        { x: 1000, y: 510, w: 340, h: 250, type: "meadow" },
        // High bonus cloud above mid meadow (reached via heart spring!)
        { x: 1120, y: 270, w: 175, h: 34, type: "cloud" },
        // Checkpoint island
        { x: 1440, y: 480, w: 230, h: 280, type: "meadow" },
        // Moving rainbow cloud over a cheerful gap
        { x: 1750, y: 440, w: 150, h: 34, type: "moving", axis: "x", range: 95, speed: 1.45 },
        // Stepped clouds up
        { x: 2040, y: 460, w: 220, h: 36, type: "cloud" },
        { x: 2330, y: 390, w: 155, h: 36, type: "cloud" },
        // Finish meadow with Ribbon Archway
        { x: 2520, y: 460, w: 330, h: 300, type: "meadow" },
      ],
      springs: [
        { x: 1055, y: 510 }, // Launches straight up to the bonus Golden Letter cloud!
        { x: 2215, y: 460 },
      ],
      checkpoints: [{ x: 1530, y: 480 }],
      enemies: [
        { x: 1210, y: 466, minX: 1120, maxX: 1300, speed: 68 },
        { x: 2130, y: 416, minX: 2055, maxX: 2220, speed: 75 },
      ],
      goldenLetter: { x: 1205, y: 215 },
      hearts: [
        ...heartArc(220, 480, 4, 42, 32),
        ...heartArc(430, 410, 3, 44, 24),
        ...heartArc(675, 355, 3, 44, 24),
        ...heartArc(1055, 290, 3, 28, 35),
        ...heartArc(1745, 345, 4, 48, 28),
        ...heartArc(2340, 305, 3, 44, 22),
      ],
      goal: { x: 2690, y: 460, kind: "arch" },
    },

    // =========================================================================
    // WORLD 2: Peachy Blossom Skies (Sakura petals, cotton-candy puff clouds, vertical movers!)
    // =========================================================================
    {
      id: 1,
      theme: {
        skyTop: "#ff9bb3",
        skyMid: "#ffc9a9",
        skyBot: "#fff0cb",
        hillBack: "#f7b5c8",
        hillFront: "#ffc4d6",
        cloudFill: "#fff9f5",
        cloudShade: "#ffd2c2",
        grassTop: "#ff9fc2",
        grassBody: "#f6c1a2",
        hasRainbow: false,
        petals: true,
        stars: false,
      },
      width: 3250,
      height: 780,
      spawn: { x: 85, y: 500 },
      platforms: [
        { x: 0, y: 570, w: 340, h: 210, type: "meadow" },
        // Bouncy puff cotton-candy clouds!
        { x: 420, y: 520, w: 140, h: 34, type: "puff" },
        { x: 640, y: 465, w: 140, h: 34, type: "puff" },
        // Blossom terrace with grumpy cloud
        { x: 860, y: 495, w: 290, h: 285, type: "meadow" },
        // Vertical elevator rainbow cloud
        { x: 1235, y: 410, w: 145, h: 34, type: "moving", axis: "y", range: 95, speed: 1.55 },
        // High sky island with spring + checkpoint
        { x: 1465, y: 365, w: 270, h: 38, type: "cloud" },
        // Secret high blossom cloud (Golden Letter!)
        { x: 1620, y: 175, w: 150, h: 32, type: "cloud" },
        // Fun spring-and-puff downhill playground
        { x: 1830, y: 465, w: 260, h: 315, type: "meadow" },
        { x: 2170, y: 430, w: 135, h: 34, type: "puff" },
        { x: 2385, y: 400, w: 155, h: 34, type: "moving", axis: "x", range: 90, speed: 1.75 },
        { x: 2675, y: 435, w: 215, h: 36, type: "cloud" },
        // Finish gazebo meadow
        { x: 2945, y: 455, w: 305, h: 325, type: "meadow" },
      ],
      springs: [
        { x: 1520, y: 365 }, // Boosts up to Golden Letter!
        { x: 2045, y: 465 },
        { x: 2845, y: 435 },
      ],
      checkpoints: [{ x: 1615, y: 365 }],
      enemies: [
        { x: 980, y: 451, minX: 885, maxX: 1110, speed: 82 },
        { x: 1940, y: 421, minX: 1855, maxX: 2020, speed: 86 },
        { x: 2760, y: 391, minX: 2690, maxX: 2825, speed: 78 },
      ],
      goldenLetter: { x: 1695, y: 120 },
      hearts: [
        ...heartArc(430, 440, 3, 44, 20),
        ...heartArc(650, 385, 3, 44, 20),
        ...heartArc(1250, 260, 3, 42, 24),
        ...heartArc(1865, 365, 4, 46, 26),
        ...heartArc(2395, 315, 4, 44, 26),
        ...heartArc(2850, 310, 3, 42, 30),
      ],
      goal: { x: 3110, y: 455, kind: "arch" },
    },

    // =========================================================================
    // WORLD 3: Starlight Cloud Castle (Lavender twilight-pastel + Big Hug Reunion!)
    // =========================================================================
    {
      id: 2,
      theme: {
        skyTop: "#7f6bc4",
        skyMid: "#d49de8",
        skyBot: "#ffd7eb",
        hillBack: "#b38cd9",
        hillFront: "#e5b8f4",
        cloudFill: "#fff7fe",
        cloudShade: "#e3c5f7",
        grassTop: "#d4a8ff",
        grassBody: "#b889e6",
        hasRainbow: true,
        petals: true,
        stars: true,
      },
      width: 3450,
      height: 780,
      spawn: { x: 85, y: 500 },
      platforms: [
        { x: 0, y: 570, w: 320, h: 210, type: "meadow" },
        { x: 405, y: 505, w: 150, h: 36, type: "cloud" },
        { x: 635, y: 445, w: 140, h: 34, type: "puff" },
        { x: 865, y: 445, w: 155, h: 34, type: "moving", axis: "x", range: 85, speed: 1.75 },
        // Starlight balcony
        { x: 1150, y: 475, w: 280, h: 305, type: "meadow" },
        // Spring climb!
        { x: 1495, y: 315, w: 175, h: 36, type: "cloud" },
        // Checkpoint bridge
        { x: 1755, y: 410, w: 265, h: 370, type: "meadow" },
        // Vertical & cloud spring bounce
        { x: 2105, y: 375, w: 145, h: 34, type: "moving", axis: "y", range: 85, speed: 1.7 },
        { x: 2340, y: 310, w: 145, h: 34, type: "cloud" },
        // Bonus upper starlight cloud (Golden Letter #3!)
        { x: 2335, y: 145, w: 155, h: 32, type: "cloud" },
        // Final ascending rainbow clouds!
        { x: 2565, y: 385, w: 210, h: 36, type: "cloud" },
        // GRAND CLOUDBERRY CASTLE TERRACE (Reunion!)
        { x: 2860, y: 395, w: 590, h: 385, type: "meadow" },
      ],
      springs: [
        { x: 1380, y: 475 },
        { x: 2395, y: 310 }, // Launches right to Golden Letter #3!
        { x: 2735, y: 385 },
      ],
      checkpoints: [{ x: 1870, y: 410 }],
      enemies: [
        { x: 1250, y: 431, minX: 1175, maxX: 1350, speed: 88 },
        { x: 1930, y: 366, minX: 1790, maxX: 1995, speed: 84 },
        { x: 2650, y: 341, minX: 2580, maxX: 2710, speed: 82 },
      ],
      goldenLetter: { x: 2412, y: 92 },
      hearts: [
        ...heartArc(415, 420, 3, 44, 22),
        ...heartArc(880, 360, 4, 44, 24),
        ...heartArc(1390, 250, 3, 42, 32),
        ...heartArc(1520, 235, 3, 46, 20),
        ...heartArc(2125, 235, 3, 44, 24),
        ...heartArc(2750, 265, 4, 44, 28),
      ],
      goal: { x: 3175, y: 395, kind: "castle" },
    },
  ];
})();
