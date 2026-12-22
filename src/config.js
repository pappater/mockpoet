// Configuration file for mockpoet app
export const CONFIG = {
  // All literary works configuration
  novels: {
    weight_of_promises: {
      title: "The Weight of Promises",
      description: "A Dostoevskian study of inherited debt, moral reckoning, and quiet redemption.",
      gist: {
        username: 'pappater',
        id: '51893c25959355bda1884804375ec3d8'
      },
      localPath: 'docs/novel-gist',
      type: 'novel'
    },
    indifferent_shore: {
      title: "The Indifferent Shore",
      description: "An existential portrait of detachment, sunlight, and consequence along the coast.",
      gist: {
        username: 'pappater',
        id: 'b12ff3b5ea6e9f42a7becfc2cc1aeece'
      },
      localPath: 'docs/stranger-novel',
      type: 'novel'
    },
    moonbound_devotion: {
      title: "Moonbound Devotion",
      description: "A sweeping paranormal romance of rivalry, fated bonds, and ancient forest magic.",
      gist: {
        username: 'pappater',
        id: 'af676da598e2040a0cdd2cb4b9ca48e3'
      },
      localPath: 'docs/werewolf-novel',
      type: 'novel'
    },
    sun_also_rises_again: {
      title: "The Sun Also Rises Again",
      description: "Spare, luminous post-war prose tracing restlessness, loyalty, and unspoken longing.",
      gist: {
        username: 'pappater',
        id: 'a438cb90b4c76029c58cf54d66b22135'
      },
      localPath: 'docs/hemingway-novel',
      type: 'novel'
    },
    clueless_mind: {
      title: "Clueless Mind",
      description: "An intimate psychological chronicle of memory, perception, and quiet interiority.",
      gist: {
        username: 'pappater',
        id: '3a3f09a5c44889a6f40419f080b15437'
      },
      localPath: 'docs/clueless-mind',
      type: 'novel'
    },
    bureaucratic_odyssey: {
      title: "The Bureaucratic Odyssey",
      description: "A biting corporate satire of forms, memos, and one clerk's quiet subversion.",
      gist: {
        username: 'pappater',
        id: 'ff59af4ea49a2da689e6e9ba91909ccf'
      },
      localPath: 'docs/satire-novel',
      type: 'novel'
    },
    paper_lantern: {
      title: "The Paper Lantern",
      description: "Daily literary short stories in the spirit of Borges, Chekhov, Calvino, and Lahiri.",
      gist: {
        username: 'pappater',
        id: 'df89c0f6cab9fa9f899cfdfdce730c79'
      },
      localPath: 'docs/paper-lantern',
      type: 'short_stories'
    },
    unedited_hour: {
      title: "The Unedited Hour",
      description: "Daily stream-of-consciousness monologues written in the raw, unedited voices of ordinary people across ages and walks of life.",
      gist: {
        username: 'pappater',
        id: '3e2ef1fa4d979b753e653924ab37181e'
      },
      localPath: 'docs/unedited-hour',
      type: 'short_stories',
      subgenre: 'Stream of Consciousness'
    },
    flying_banana: {
      title: "Flying Banana",
      description: "Complete archive of 297 short stories inspired by modern classic storytellers.",
      gist: {
        username: 'pappater',
        id: 'efc9cfe56f7bc265ec0043f0ffbd533c'
      },
      localPath: 'docs/flying-banana',
      type: 'short_stories'
    },
    salt_and_amber: {
      title: "Salt & Amber",
      description: "A daily English verse collection exploring memory, nature, and lyric craft.",
      gist: {
        username: 'pappater',
        id: 'a6d1d75647e261d3c71ad9b3ef9defcb'
      },
      localPath: 'docs/salt-and-amber',
      type: 'poems'
    },
    tamil_poetry: {
      title: "காற்றில் கலந்த கவிதை (Tamil Poetry)",
      description: "Daily Tamil poetry spanning Sangam landscapes, Venba couplets, and modern Pudukkavithai.",
      gist: {
        username: 'pappater',
        id: '010a1b677a803e4b158eedee887102b0'
      },
      localPath: 'docs/tamil-poetry',
      type: 'poems',
      language: 'Tamil'
    },
    thinai_thuligal: {
      title: "திணைத் துளிகள் (Thinai Drops)",
      description: "Daily Tamil lyrical miniatures and modern micro-poems rooted in the five Sangam terrains and contemporary stillness.",
      gist: {
        username: 'pappater',
        id: 'bd643488911d95795a64239faa91415c'
      },
      localPath: 'docs/thinai-thuligal',
      type: 'poems',
      subgenre: 'Tamil Micro-Verse',
      language: 'Tamil'
    },
    hydrogen_jukebox: {
      title: "Hydrogen Jukebox",
      description: "Completed 298-poem anthology echoing twentieth-century modernist and beat voices.",
      gist: {
        username: 'pappater',
        id: 'f80e0314b03be59d97a32e27f1fce44c'
      },
      localPath: 'docs/hydrogen-jukebox',
      type: 'poems'
    },
    of_old_man: {
      title: "Of Old Man",
      description: "Completed 297-poem formal exploration across villanelles, haiku, rengas, and odes.",
      gist: {
        username: 'pappater',
        id: '9fa4af8eb29c0097cc525f2d38503c2e'
      },
      localPath: 'docs/of-old-man',
      type: 'poems'
    },
    wandering_minstrel: {
      title: "Wandering Minstrel",
      description: "Completed 298-ballad chronicle of sea songs, folk tales, and lyrical travelogues.",
      gist: {
        username: 'pappater',
        id: 'd1e19d73ef4f0c8949b184d368f11493'
      },
      localPath: 'docs/wandering-minstrel',
      type: 'poems'
    },
    curious_ledger: {
      title: "The Curious Ledger",
      description: "Daily reflective essays randomly generated at Low, Medium, and High reading difficulty.",
      gist: {
        username: 'pappater',
        id: '432d971dd0ae285eb95d6a3617a33b23'
      },
      localPath: 'docs/curious-ledger',
      type: 'essays',
      subgenre: 'Essays'
    },
    tech_ledger: {
      title: "The Silicon Ledger",
      description: "Daily essays on thoughtful software, everyday tools, design, and modern computing.",
      gist: {
        username: 'pappater',
        id: '34a2bc4a063bf540142515051c9d5d7c'
      },
      localPath: 'docs/tech-essays',
      type: 'essays',
      subgenre: 'Tech Essays'
    },
    morning_editorial: {
      title: "The Morning Editorial",
      description: "Daily newspaper-style editorials providing deep civic, historical, and institutional context behind the news.",
      gist: {
        username: 'pappater',
        id: 'bf0302f7e7ca0c281993f9b61fb74fb6'
      },
      localPath: 'docs/morning-editorial',
      type: 'essays',
      subgenre: 'Editorial'
    },
    everyday_manual: {
      title: "The Everyday Manual",
      description: "Daily practical how-to guides on household craft, repair, kitchen technique, and everyday skills.",
      gist: {
        username: 'pappater',
        id: 'a62097508b183dd0dba825855c3c14be'
      },
      localPath: 'docs/everyday-manual',
      type: 'essays',
      subgenre: 'How-To Guide'
    },
    world_frontpage: {
      title: "The World Frontpage",
      description: "Daily Hacker News–style index of high-trending reads across the entire web—science, history, culture, economics, craft, and oddities with zero category limits.",
      gist: {
        username: 'pappater',
        id: '4222ce89fec44cb7d511426869fa7aad'
      },
      localPath: 'docs/world-frontpage',
      type: 'essays',
      subgenre: 'Trending Web'
    },
    quiet_engines: {
      title: "The Quiet Engines",
      description: "A serialized non-fiction history of how everyday mechanisms—clocks, milestones, lead type, and water tanks—remade human habit.",
      gist: {
        username: 'pappater',
        id: '4499b3bc01aad0cb608b71c9e56af43f'
      },
      localPath: 'docs/quiet-engines',
      type: 'non_fiction'
    },
    before_it_had_a_name: {
      title: "Before It Had a Name",
      description: "A serialized non-fiction history of how unnamed breakthroughs—zero, double-entry ledgers, quarantine flags, musical temperament, and shipping containers—quietly reordered civilization.",
      gist: {
        username: 'pappater',
        id: 'e77610338c1b1827911e06a5c2bce736'
      },
      localPath: 'docs/before-it-had-a-name',
      type: 'non_fiction',
      subgenre: 'History of Ideas'
    },
    clockmakers_alibi: {
      title: "The Clockmaker's Alibi",
      description: "Ongoing 3-act chamber mystery at a fog-bound railway station, updating daily until finale.",
      gist: {
        username: 'pappater',
        id: 'c7708d673376868fb0306ae83cfc90fc'
      },
      localPath: 'docs/clockmakers-alibi',
      type: 'drama'
    },
    monsoon_street: {
      title: "Glass Houses on Monsoon Street",
      description: "Ongoing 3-act family tragicomedy in a rain-swept Chennai courtyard, updating daily until finale.",
      gist: {
        username: 'pappater',
        id: 'c2e60a58858e2b82096478f58a57fe4d'
      },
      localPath: 'docs/monsoon-street',
      type: 'drama'
    },
    absurd_ascent: {
      title: "The Absurd Ascent",
      description: "A completed 3-act theatrical farce skewering ambition, vanity, and social climbing.",
      gist: {
        username: 'pappater',
        id: 'e8e6f2e6c00d3abcf9a407e2d014d8bd'
      },
      localPath: 'docs/farce-drama',
      type: 'drama'
    },
    pocket_wisdom: {
      title: "Pocket Wisdom & Kurals",
      description: "Daily bilingual aphorisms, Tamil couplets, and short contemplative reflections.",
      gist: {
        username: 'pappater',
        id: '84a9de0a64311bbf4801818391fcb3d2'
      },
      localPath: 'docs/pocket-wisdom',
      type: 'quotes',
      language: 'English & Tamil'
    },
    stray_ink: {
      title: "Stray Ink",
      description: "Original poems gathered as they arrive across changing intervals.",
      gist: {
        username: 'pappater',
        id: 'eee4d7cb1f5b2b0c67473ff483b9d43a'
      },
      gistOnly: true,
      type: 'poems',
      hiddenFromCatalog: true
    }
  },

  digest: {
    masthead: 'MOCKPOET',
    curatedImagesGistId: 'd4a84a46d9339d63be6ce67c9f752105',
    thirukkuralGistId: 'c645480b48906ffea51f7b70578a9d51',
    nicheQuotesGistId: '94d4e69eb365c0bde1af10fe053d10ac',
    digestArchiveGistId: '630be2c8a6090040524f10f9e151fb73',
    gistUsername: 'pappater',
  },

  newsWire: {
    gist: {
      username: 'pappater',
      id: 'fe147ae7acdf6fd01d919d86d2c12af7'
    }
  },

  // Legacy configuration for backward compatibility
  gist: {
    username: 'pappater',
    id: '51893c25959355bda1884804375ec3d8'
  },
  localPath: 'docs/novel-gist'
};
