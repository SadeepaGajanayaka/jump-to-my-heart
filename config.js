/**
 * JUMP TO MY HEART — Easy Personalization Config
 *
 * Edit the names and sweet messages below to make this platformer 100% yours!
 * Tip: You can also click "Personalize" on the title screen to edit inside
 * the game and generate a ready-to-send shareable link.
 */
window.LOVE_GAME_CONFIG = {
  herName: "My Love",
  yourName: "Yours Forever",
  gameTitle: "Jump to My Heart",
  tagline:
    "Bounce across 3 pastel cloud worlds, bop grumpy rainclouds into sunshine, and leap straight into my arms!",

  // Each of the 3 playable worlds has a hidden Golden Love Letter + a Level Clear note
  levels: [
    {
      name: "World 1: Cotton Candy Meadow",
      goldenLetter:
        "Just like jumping on clouds, being with you makes every ordinary day feel light, bright, and magical!",
      clearHeadline: "You Make My Heart Bounce!",
      clearNote:
        "One world down, two to go—I'm cheering for you from the top of the sky!",
    },
    {
      name: "World 2: Peachy Blossom Skies",
      goldenLetter:
        "Your smile is my favorite sunrise and your laugh is my favorite song in the whole universe.",
      clearHeadline: "Soaring Through the Clouds!",
      clearNote:
        "You're almost at the Cloud Castle… I saved the biggest hug in the world just for you!",
    },
    {
      name: "World 3: Starlight Cloud Castle",
      goldenLetter:
        "No matter how high the jump or how many clouds are in the way, I will always choose you, every single time.",
      clearHeadline: "You Made It to My Heart!",
      clearNote: "Forever and always, you are my favorite adventure.",
    },
  ],

  // Grand Finale sky banner & love card after the big hug!
  finale: {
    skyBanner: "I LOVE YOU SO MUCH",
    cardHeading: "I Love You So Much",
    message:
      "I made this little game just to see you smile—because you make my life feel like the happiest, brightest adventure every single day. Thank you for being my favorite person, my best friend, and my whole heart. I love you so, so much!",
    closing: "All my love & endless hugs,",
  },
};

