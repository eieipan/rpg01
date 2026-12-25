import {
  DialogueLine,
  QuestItem,
  SpeakerId,
  SpeakerProfile,
  WorldNpcDef,
} from '../types';

export const SPEAKER_PROFILES: Record<SpeakerId, SpeakerProfile> = {
  leo: {
    id: 'leo',
    name: 'Leo',
    roleTag: "Store Owner's Son",
    portraitPath: 'assets/portraits/leo.png',
    accentColor: '#f97316',
    blipPitch: 430,
  },
  maya: {
    id: 'maya',
    name: 'Maya',
    roleTag: "Teacher's Niece",
    portraitPath: 'assets/portraits/maya.png',
    accentColor: '#14b8a6',
    blipPitch: 560,
  },
  toby: {
    id: 'toby',
    name: 'Toby',
    roleTag: 'Arcade Kid',
    portraitPath: 'assets/portraits/toby.png',
    accentColor: '#eab308',
    blipPitch: 510,
  },
  chloe: {
    id: 'chloe',
    name: 'Chloe',
    roleTag: 'Bakery Daughter',
    portraitPath: 'assets/portraits/chloe.png',
    accentColor: '#f472b6',
    blipPitch: 600,
  },
  sam: {
    id: 'sam',
    name: 'Sam',
    roleTag: 'Bike Shop Kid',
    portraitPath: 'assets/portraits/sam.png',
    accentColor: '#fb923c',
    blipPitch: 470,
  },
  leos_dad: {
    id: 'leos_dad',
    name: "Leo's Dad",
    roleTag: 'Corner Store Owner',
    portraitPath: 'assets/portraits/leos_dad.png',
    accentColor: '#22d3ee',
    blipPitch: 250,
    isGlitched: true,
  },
  aunt_teacher: {
    id: 'aunt_teacher',
    name: "Maya's Aunt",
    roleTag: 'Oakridge Teacher',
    portraitPath: 'assets/portraits/aunt_teacher.png',
    accentColor: '#38bdf8',
    blipPitch: 310,
    isGlitched: true,
  },
  boss_404_golem: {
    id: 'boss_404_golem',
    name: 'THE 404 GOLEM',
    roleTag: 'Tangled Router Colossus',
    portraitPath: 'assets/portraits/boss_404_golem.png',
    accentColor: '#f43f5e',
    blipPitch: 175,
    isGlitched: true,
  },
  park_kid: {
    id: 'park_kid',
    name: 'Benny',
    roleTag: 'Park Pond Kid',
    portraitPath: 'assets/portraits/park_kid.png',
    accentColor: '#38bdf8',
    blipPitch: 540,
  },
};

export const SCENE_1_CUTSCENE_TITLE = 'ACT 1 • SCENE 1: THE CORNER STORE BLACKOUT';

export const SCENE_1_CUTSCENE: DialogueLine[] = [
  {
    speakerId: 'leos_dad',
    emotion: 'FROZEN MID-SCAN',
    text: '*BEEP—BZZT!* ...Three ninety-nine... three ninety-nine... [BUFFERING 99%]',
    cue: 'dad_beep',
  },
  {
    speakerId: 'leo',
    emotion: 'WORRIED',
    text: "Dad?! Come on, not again! His price gun is blinking nonstop, and he's completely frozen mid-scan!",
  },
  {
    speakerId: 'maya',
    emotion: 'URGENT',
    text: 'Leo! Guys! The Wi-Fi relay tower just blacked out—and my aunt is stuck at the schoolyard repeating the exact same chalkboard equation over and over!',
    cue: 'maya_rush_in',
  },
  {
    speakerId: 'toby',
    emotion: 'TECH SCAN',
    text: 'Whoa, my modded handheld is going haywire! Massive static spikes are radiating straight out of the Oakridge Park Glitch Zone!',
    cue: 'glitch_pulse',
  },
  {
    speakerId: 'chloe',
    emotion: 'FIRED UP',
    text: "My mom froze by the bakery counter too! I packed warm Juice Boxes and Battery Packs—nobody messes with our neighborhood!",
    cue: 'kids_gather',
  },
  {
    speakerId: 'sam',
    emotion: 'HYPED',
    text: "Say less! Five-kid squad is officially on the clock. Let's roll to the Park Glitch Zone and see what broke the signal!",
  },
  {
    speakerId: 'leo',
    emotion: 'DETERMINED',
    text: "Alright crew, stick together! Let's head southeast and investigate Oakridge Park!",
  },
];

export const WORLD_NPCS: WorldNpcDef[] = [
  {
    id: 'npc_leos_dad',
    speakerId: 'leos_dad',
    name: "Leo's Dad",
    spriteKey: 'npc_leos_dad',
    spritePath: 'assets/sprites/npc_leos_dad.png',
    x: 446,
    y: 482,
    scale: 0.27,
    radius: 66,
    floatingTag: 'BEEP... 99%',
    unfrozenTag: 'Back in business!',
    hasPriceGun: true,
    restocksShop: false,
    inspectPrompt: "Talk to Leo's Dad",
    dialogueLines: [
      {
        speakerId: 'leos_dad',
        emotion: 'FROZEN MID-SCAN',
        text: '*BEEP—BZZT!* ...Aisle two, three ninety-nine... please wait... [BUFFERING 99%]',
        cue: 'dad_beep',
      },
      {
        speakerId: 'leo',
        emotion: 'WORRIED',
        text: "Hang tight, Dad! I topped up our Juice Boxes [F] and Battery Packs [G] from the counter—we'll fix the signal and unfreeze you!",
      },
    ],
    unfrozenDialogueLines: [
      {
        speakerId: 'leos_dad',
        emotion: 'CONFUSED & GRATEFUL',
        text: "Still can't believe I priced the exact same bag of cheese puffs four hundred times! Thanks for rebooting Oakridge, kiddo—snacks are on the house!",
      },
      {
        speakerId: 'leo',
        emotion: 'CHEERFUL',
        text: "Anytime, Dad! Just maybe put the price gun on standby for the rest of the afternoon!",
      },
    ],
  },
  {
    id: 'npc_aunt_teacher',
    speakerId: 'aunt_teacher',
    name: "Maya's Aunt",
    spriteKey: 'npc_aunt_teacher',
    spritePath: 'assets/sprites/npc_aunt_teacher.png',
    x: 428,
    y: 970,
    scale: 0.26,
    radius: 86,
    floatingTag: '2x + 4 = 12...',
    unfrozenTag: 'x = 4! Finally!',
    hasPriceGun: false,
    inspectPrompt: "Talk to Maya's Aunt",
    dialogueLines: [
      {
        speakerId: 'aunt_teacher',
        emotion: 'STUCK IN LOOP',
        text: 'Class, solve for x... 2x + 4 = 12... subtract four... 2x + 4 = 12... [REPEATING]',
      },
      {
        speakerId: 'maya',
        emotion: 'URGENT',
        text: "See?! She's been writing that exact equation in mid-air since the blackout hit. Let's track down what's causing the Park Glitch Zone!",
      },
    ],
    unfrozenDialogueLines: [
      {
        speakerId: 'aunt_teacher',
        emotion: 'AMUSED',
        text: "I have chalk dust all over my blazer and apparently I lectured a pigeon on linear algebra for twenty minutes! Extra credit for all five of you!",
      },
      {
        speakerId: 'maya',
        emotion: 'RELIEVED',
        text: "Haha, I'll take that extra credit! Glad you're back to normal, Auntie!",
      },
    ],
  },
  {
    id: 'npc_park_kid',
    speakerId: 'park_kid',
    name: 'Benny',
    spriteKey: 'npc_park_kid',
    spritePath: 'assets/sprites/npc_park_kid.png',
    x: 1038,
    y: 1004,
    scale: 0.21,
    radius: 82,
    floatingTag: 'Lost my relays!',
    unfrozenTag: "Pond's back online!",
    isSideQuestNpc: true,
    inspectPrompt: 'Talk to Benny',
    dialogueLines: [],
  },
];

export const SCENE_2_CUTSCENE_TITLE = 'ACT 1 • SCENE 2: THE FROZEN ARCADE';

export const SCENE_2_ARCADE_INTRO: DialogueLine[] = [
  {
    speakerId: 'toby',
    emotion: 'SHOCKED',
    text: "Whoa—every machine in here is frozen on the attract screen! Even the claw crane is buzzing at sixty hertz!",
  },
  {
    speakerId: 'leo',
    emotion: 'ALERT',
    text: 'Look at those flickering neon signs and scattered tokens... and glitches patrolling the aisles. The blackout hit this place hard.',
  },
  {
    speakerId: 'toby',
    emotion: 'TECH SCAN',
    text: 'Hold up—my modded handheld is spiking off the charts! The glitch signal is leaking straight out of the Old Claw Machine and the High-Score Cabinet!',
    cue: 'glitch_pulse',
  },
  {
    speakerId: 'maya',
    emotion: 'ANALYZING',
    text: 'And look up north by the Back Room door—those three glowing floor switches are wired straight to the lock. If our party steps across them together, we can trip the circuit!',
  },
  {
    speakerId: 'chloe',
    emotion: 'FIRED UP',
    text: "Grab any scattered tokens on the carpet and stay sharp around those glitches. Let's inspect those cabinets and unlock the Back Room!",
  },
  {
    speakerId: 'sam',
    emotion: 'HYPED',
    text: "Squad puzzle and arcade raid? Say less—let's roll!",
  },
];

export const ARCADE_CLAW_DIALOGUE: DialogueLine[] = [
  {
    speakerId: 'toby',
    emotion: 'EUREKA',
    text: 'Wait a second! Look inside the glass—the claw motor is looping the exact same static frequency as the Wi-Fi Relay Tower! The glitch is spreading right out of this Old Claw Machine!',
    cue: 'glitch_pulse',
  },
  {
    speakerId: 'chloe',
    emotion: 'WORRIED',
    text: 'Even the pixel plushies inside are jittering in place! No wonder the arcade froze solid.',
  },
  {
    speakerId: 'leo',
    emotion: 'DETERMINED',
    text: "Check those power cables snaking out the back of the machine—they run straight toward the locked Back Room. Let's check the High-Score Cabinet too!",
  },
];

export const ARCADE_HIGHSCORE_DIALOGUE: DialogueLine[] = [
  {
    speakerId: 'toby',
    emotion: 'TECH SCAN',
    text: 'No way! My all-time 999,990 high score is scrambled into glitch hex—and this High-Score Cabinet is broadcasting interference straight into the arcade floor!',
    cue: 'glitch_pulse',
  },
  {
    speakerId: 'maya',
    emotion: 'FOCUSED',
    text: 'Both the Old Claw Machine and the High-Score Cabinet are acting like repeaters for something locked behind that north door.',
  },
  {
    speakerId: 'sam',
    emotion: 'HYPED',
    text: 'Line up on the three glowing pressure tiles in front of the door together and let’s crack the Back Room wide open!',
  },
];

export const ARCADE_BACKROOM_LOCKED_DIALOGUE: DialogueLine[] = [
  {
    speakerId: 'maya',
    emotion: 'ANALYZING',
    text: 'The magnetic lock on the Back Room door is sealed tight. See those three glowing pressure tiles right in front of it?',
  },
  {
    speakerId: 'toby',
    emotion: 'TECH SCAN',
    text: 'Walk our five-kid crew straight across all three tiles together so our footsteps light them up at the same time!',
  },
];

export const ARCADE_BACKROOM_NODE_DIALOGUE: DialogueLine[] = [
  {
    speakerId: 'toby',
    emotion: 'VICTORY',
    text: "BOOM! Found it—Signal Node #1, the Arcade Core! It was jammed right into the back-room breaker, hijacking the Old Claw Machine and my High-Score Cabinet!",
    cue: 'glitch_pulse',
  },
  {
    speakerId: 'maya',
    emotion: 'RELIEVED',
    text: "Stabilizing the frequency now... Locked in! That's one of the four missing Signal Nodes recovered, and the static across the arcade is already fading!",
  },
  {
    speakerId: 'chloe',
    emotion: 'CHEERFUL',
    text: 'Look at this back-room stash too—Pocket Change, Scrap Parts, and fresh Battery Packs! Awesome detective work, Toby!',
  },
  {
    speakerId: 'sam',
    emotion: 'HYPED',
    text: "Let's swing back out to Oakridge, upgrade our gear at the Bike Shop, and hunt down the rest of the Signal Nodes!",
  },
];

export const SCENE_3_CUTSCENE_TITLE = 'ACT 1 • SCENE 3: THE RELAY TOWER ROOFTOP';

export const SCENE_3_BOSS_INTRO: DialogueLine[] = [
  {
    speakerId: 'leo',
    emotion: 'AWE',
    text: "We made it to the top of the Wi-Fi Relay Tower! Look at that satellite dish—it's completely wrapped in glitch static!",
  },
  {
    speakerId: 'boss_404_golem',
    emotion: 'SIGNAL OVERLOAD',
    text: '*KRZZT—404!* CONNECTION REFUSED... PACKET LOSS 100%... OAKRIDGE SIGNAL BELONGS TO THE STATIC!',
    cue: 'boss_roar',
  },
  {
    speakerId: 'toby',
    emotion: 'SHOCKED',
    text: 'WHOA!! That giant monster is built out of tangled routers, blinking server racks, and frayed Ethernet cables—it’s THE 404 GOLEM!',
  },
  {
    speakerId: 'maya',
    emotion: 'STRATEGIZING',
    text: 'Look closely—its Static Shield is powered by those three exposed Antenna Nodes! Everyone focus your attacks on the Antenna Nodes while I use Pop Quiz to strip its shield!',
  },
  {
    speakerId: 'chloe',
    emotion: 'FIRED UP',
    text: "I've got warm cinnamon buns and Juice Boxes ready! Stick together and watch out for its static shockwaves!",
  },
  {
    speakerId: 'sam',
    emotion: 'HYPED',
    text: "Let's unplug this overgrown router once and for all! Oakridge crew—move in!",
  },
];

export const SCENE_3_VICTORY_TITLE = 'CLIMAX COMPLETE • OAKRIDGE SIGNAL RESTORED!';

export const SCENE_3_VICTORY_CUTSCENE: DialogueLine[] = [
  {
    speakerId: 'toby',
    emotion: 'VICTORY',
    text: 'BOOM!! The 404 Golem just blue-screened into a million pixels! Rebooting the main Relay Dish now—HOLD ON!',
    cue: 'tower_power_on',
  },
  {
    speakerId: 'maya',
    emotion: 'RELIEVED',
    text: 'Signal strength climbing... 50%... 85%... 100%! Full five bars across all of Oakridge! My aunt and every adult downtown should be unfreezing right now!',
  },
  {
    speakerId: 'leo',
    emotion: 'CHEERFUL',
    text: "Dad's price gun finally stopped beeping! We actually did it—the whole neighborhood is back online!",
  },
  {
    speakerId: 'chloe',
    emotion: 'CELEBRATING',
    text: 'Warm cinnamon buns at the bakery are officially on the house for the whole squad! You guys were unstoppable!',
  },
  {
    speakerId: 'sam',
    emotion: 'HYPED',
    text: "Best summer break squad in Oakridge history! Let's head back down the hatch whenever we're ready to cruise around town!",
  },
];

export const ROOFTOP_DISH_RESTORED_DIALOGUE: DialogueLine[] = [
  {
    speakerId: 'toby',
    emotion: 'VICTORY',
    text: 'The Oakridge Wi-Fi Relay Dish is humming at a clean 5.0 GHz! Zero packet loss, zero glitches—summer break is saved!',
  },
];

export const EPILOGUE_CUTSCENE_TITLE = 'EPILOGUE • FIVE BARS OVER OAKRIDGE';

export const EPILOGUE_CUTSCENE: DialogueLine[] = [
  {
    speakerId: 'toby',
    emotion: 'SIGNAL RESTORED',
    text: 'Check out the Wi-Fi Relay Tower—the beacon just switched from error red to full emerald green! Five bars sweeping all across Oakridge!',
    cue: 'epilogue_tower_pulse',
  },
  {
    speakerId: 'leos_dad',
    emotion: 'CONFUSED',
    text: 'Whoa—wait a second! Why am I standing outside holding a blinking price gun at forty items a minute?! Did I just price-tag the same bag of chips nine hundred times?!',
    cue: 'epilogue_dad_unfreeze',
  },
  {
    speakerId: 'leo',
    emotion: 'LAUGHING',
    text: "Haha, welcome back to the real world, Dad! You were stuck buffering at 99% all afternoon—but don't worry, we rebooted the tower!",
  },
  {
    speakerId: 'aunt_teacher',
    emotion: 'BEWILDERED',
    text: "Hold on... why is there chalk dust in my hair, and did I really just write '2x + 4 = 12' forty times in mid-air?! At least tell me somebody solved for x!",
    cue: 'epilogue_aunt_unfreeze',
  },
  {
    speakerId: 'maya',
    emotion: 'SMILING',
    text: "x equals 4, Auntie! And we even debugged the entire neighborhood—so I think the whole crew earned extra credit!",
  },
  {
    speakerId: 'chloe',
    emotion: 'CELEBRATING',
    text: "Everyone over to the bakery! Mom's unfrozen too and she pulled fresh trays of cinnamon buns, glazed croissants, and hot cocoa straight out of the oven—100% FREE for the heroes of Oakridge!",
    cue: 'epilogue_bakery_party',
  },
  {
    speakerId: 'sam',
    emotion: 'HYPED',
    text: 'Free pastries AND full Wi-Fi?! Best summer break adventure ever! To the Oakridge Five—nobody breaks our neighborhood signal!',
  },
];

export const SUBWAY_INTRO_TITLE = 'SIDE DUNGEON • THE SUBWAY UNDERPASS';

export const SUBWAY_INTRO_DIALOGUE: DialogueLine[] = [
  {
    speakerId: 'sam',
    emotion: 'ALERT',
    text: 'Whoa—watch those overhead fluorescents flickering! And look ahead at the metro gates... those rogue turnstiles are charging up and spinning on their own!',
  },
  {
    speakerId: 'toby',
    emotion: 'TECH SCAN',
    text: 'My handheld is picking up Signal Node #2 pulsing at the far north end of the platform! Wait for the turnstile rings to cool down before dashing through—getting clipped drains our Energy!',
    cue: 'glitch_pulse',
  },
  {
    speakerId: 'maya',
    emotion: 'FOCUSED',
    text: 'There are glitch enemies patrolling the tiled tunnel and loose Scrap Parts scattered by the booths. Stabilize Signal Node #2 and those rogue turnstiles should shut right down!',
  },
  {
    speakerId: 'leo',
    emotion: 'DETERMINED',
    text: "Stay sharp, crew—time the turnstiles, grab the scrap, and let's lock down Signal Node #2!",
  },
];

export const SUBWAY_TICKET_BOOTH_DIALOGUE: DialogueLine[] = [
  {
    speakerId: 'leo',
    emotion: 'CURIOUS',
    text: 'The fare screen is stuck displaying "NEXT TRAIN: 404 MINUTES" and spitting out blank commuter cards!',
  },
  {
    speakerId: 'toby',
    emotion: 'TECH SCAN',
    text: 'The ticket booth breaker is wired straight into the rogue turnstiles. Once we stabilize Signal Node #2 up north, the whole station will reset to safe mode.',
  },
];

export const SUBWAY_NODE_STABILIZED_DIALOGUE: DialogueLine[] = [
  {
    speakerId: 'toby',
    emotion: 'VICTORY',
    text: 'BOOM!! Signal Node #2 — the Subway Relay — is locked back on frequency! Hear that? The fluorescent lights stopped buzzing!',
    cue: 'glitch_pulse',
  },
  {
    speakerId: 'sam',
    emotion: 'HYPED',
    text: 'And all five rogue turnstiles just switched to green! No more spinning metal shins—we own this underpass!',
  },
  {
    speakerId: 'chloe',
    emotion: 'CHEERFUL',
    text: 'Plus look at the maintenance locker behind the node—Pocket Change, Scrap Parts, and fresh Battery Packs for the whole squad!',
  },
  {
    speakerId: 'maya',
    emotion: 'RELIEVED',
    text: "That's another major Oakridge Signal Node stabilized. Let's head back up the south stairs whenever we're ready!",
  },
];

export const PARK_QUEST_OFFER_DIALOGUE: DialogueLine[] = [
  {
    speakerId: 'park_kid',
    emotion: 'WORRIED',
    text: 'Hey—you guys are the Corner Store crew, right?! When the Wi-Fi static hit Central Park, my RC duck pond controller went haywire and launched my three Pocket Signal Relays across the park!',
  },
  {
    speakerId: 'leo',
    emotion: 'FRIENDLY',
    text: 'Three Pocket Signal Relays? No sweat, Benny! We’re already sweeping Central Park—where did they land?',
  },
  {
    speakerId: 'park_kid',
    emotion: 'HOPEFUL',
    text: 'One bounced up by the north shore of the duck pond, one landed near the east park bench, and the last one rolled down into the south grove!',
  },
  {
    speakerId: 'chloe',
    emotion: 'CHEERFUL',
    text: "Don't worry, Benny! Look for their glowing cyan beacons around the park—we'll round up all three and bring them right back!",
  },
];

export const PARK_QUEST_TURNIN_DIALOGUE: DialogueLine[] = [
  {
    speakerId: 'park_kid',
    emotion: 'OVERJOYED',
    text: 'NO WAY—you found all three Pocket Signal Relays! Let me snap them back into my controller... *CLICK-WHIRR!* Look at the duck pond!',
    cue: 'glitch_pulse',
  },
  {
    speakerId: 'maya',
    emotion: 'SMILING',
    text: 'The pond fountain is sparkling again, and the local static around the benches just dropped! Nice engineering, Benny!',
  },
  {
    speakerId: 'park_kid',
    emotion: 'GRATEFUL',
    text: "Thanks a ton, guys! Take my spare Pocket Change, Scrap Parts, and two Hot Cocoa Thermoses—plus I told everyone on the block you're fixing the park, so your Corner Store Family Discount just jumped +10%!",
  },
  {
    speakerId: 'leo',
    emotion: 'HYPED',
    text: 'A permanent +10% Corner Store discount AND hot cocoa?! Anytime, Benny—keep that pond fountain humming!',
  },
];

export const PARK_QUEST_COMPLETED_DIALOGUE: DialogueLine[] = [
  {
    speakerId: 'park_kid',
    emotion: 'CHEERFUL',
    text: 'The duck pond fountain is running smooth as silk now! Good luck fixing the Wi-Fi Relay Tower, Oakridge Five!',
  },
];

export const PARK_GLITCH_ENEMY_IDS = [
  'slime_park_nw',
  'gremlin_park_ne',
  'hound_park_se',
  'drone_park_sw',
];

export function createInitialQuests(): QuestItem[] {
  return [
    {
      id: 'investigate_park',
      title: 'Investigate the Oakridge Park',
      detail: 'Walk southeast from the Corner Store into the Park Glitch Zone.',
      status: 'active',
    },
    {
      id: 'clear_park_glitch',
      title: 'Clear the Park Glitch Zone',
      detail: 'Defeat the glitch anomalies in Central Park (0/4).',
      status: 'locked',
      progress: 0,
      goal: 4,
    },
    {
      id: 'park_pond_quest',
      title: "Park Side Quest: Benny's Lost Relays",
      detail: 'Talk to Benny by the Central Park bench near the duck pond.',
      status: 'active',
    },
    {
      id: 'inspect_wifi_tower',
      title: 'Ascend the Wi-Fi Relay Tower',
      detail: 'Head south past Central Park and climb to the Relay Tower Rooftop.',
      status: 'locked',
    },
    {
      id: 'investigate_arcade',
      title: 'Investigate the Frozen Arcade',
      detail: 'Head east to Rooftop Arcade Plaza and enter The Frozen Arcade.',
      status: 'active',
    },
    {
      id: 'open_arcade_backroom',
      title: 'Open the Arcade Back Room',
      detail: 'Step on all 3 pressure tiles together to unlock the Back Room door.',
      status: 'locked',
    },
    {
      id: 'recover_arcade_node',
      title: 'Stabilize the Arcade Signal Node',
      detail: 'Enter the unlocked Back Room and stabilize Signal Node #1.',
      status: 'locked',
    },
    {
      id: 'investigate_subway',
      title: 'Explore the Subway Underpass',
      detail: 'Enter the Subway Underpass in SE Oakridge, dodge the rogue turnstiles, and stabilize Signal Node #2.',
      status: 'active',
    },
    {
      id: 'defeat_404_golem',
      title: 'Defeat The 404 Golem',
      detail: 'Ascend the Wi-Fi Relay Tower, break its Static Shield with Maya’s Pop Quiz, and destroy its Antenna Nodes!',
      status: 'active',
    },
  ];
}

export function speakerNameToId(name: string): SpeakerId {
  const lower = name.trim().toLowerCase();
  if (lower.includes('404') || lower.includes('golem')) return 'boss_404_golem';
  if (lower.includes('dad')) return 'leos_dad';
  if (lower.includes('aunt') || lower.includes('teacher')) return 'aunt_teacher';
  if (lower.includes('benny')) return 'park_kid';
  if (lower === 'maya') return 'maya';
  if (lower === 'toby') return 'toby';
  if (lower === 'chloe') return 'chloe';
  if (lower === 'sam') return 'sam';
  return 'leo';
}
