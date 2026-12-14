import { MusicBingoGenreTheme, MusicBingoCard, MusicBingoCell, MusicBingoTrack } from '../types';

export const MUSIC_BINGO_THEMES: MusicBingoGenreTheme[] = [
  {
    id: 'theme_80s_rock',
    name: '80s Rock & Stadium Anthems',
    eraLabel: '1980s Rock',
    description: 'Electrifying guitar solos, power ballads, and arena rock anthems.',
    icon: '🎸',
    color: 'from-amber-500 via-rose-600 to-red-600',
    tracks: [
      { id: 'trk_80_1', title: "Livin' on a Prayer", artist: 'Bon Jovi', releaseYear: 1986, genre: 'Arena Rock', audioHint: 'Talk-box bassline into soaring chorus' },
      { id: 'trk_80_2', title: "Don't Stop Believin'", artist: 'Journey', releaseYear: 1981, genre: 'Classic Rock', audioHint: 'Iconic piano chords and midnight train lyric' },
      { id: 'trk_80_3', title: 'Sweet Child O’ Mine', artist: 'Guns N’ Roses', releaseYear: 1987, genre: 'Hard Rock', audioHint: 'Circular high neck guitar riff' },
      { id: 'trk_80_4', title: 'Pour Some Sugar on Me', artist: 'Def Leppard', releaseYear: 1987, genre: 'Glam Metal', audioHint: 'Step inside, walk this way beat' },
      { id: 'trk_80_5', title: 'You Shook Me All Night Long', artist: 'AC/DC', releaseYear: 1980, genre: 'Hard Rock', audioHint: 'Unmistakable ringing G-chord rock groove' },
      { id: 'trk_80_6', title: 'Jump', artist: 'Van Halen', releaseYear: 1984, genre: 'Synth Rock', audioHint: 'Oberheim synth fanfare and Eddie guitar solo' },
      { id: 'trk_80_7', title: 'Eye of the Tiger', artist: 'Survivor', releaseYear: 1982, genre: 'Rock', audioHint: 'Punchy boxing anthem staccato guitars' },
      { id: 'trk_80_8', title: 'The Final Countdown', artist: 'Europe', releaseYear: 1986, genre: 'Glam Metal', audioHint: 'Epic brassy synth fanfare' },
      { id: 'trk_80_9', title: 'I Love Rock ’n’ Roll', artist: 'Joan Jett & the Blackhearts', releaseYear: 1981, genre: 'Punk Rock', audioHint: 'Jukebox dime countdown clap rhythm' },
      { id: 'trk_80_10', title: 'Summer of ’69', artist: 'Bryan Adams', releaseYear: 1984, genre: 'Rock', audioHint: 'First real six-string acoustic drive' },
      { id: 'trk_80_11', title: 'Here I Go Again', artist: 'Whitesnake', releaseYear: 1982, genre: 'Power Ballad', audioHint: 'Like a drifter born to walk alone' },
      { id: 'trk_80_12', title: 'Every Rose Has Its Thorn', artist: 'Poison', releaseYear: 1988, genre: 'Glam Metal', audioHint: 'Acoustic cowboy guitar ballad' },
      { id: 'trk_80_13', title: 'We’re Not Gonna Take It', artist: 'Twisted Sister', releaseYear: 1984, genre: 'Heavy Metal', audioHint: 'Rebellious march rhythm chorus' },
      { id: 'trk_80_14', title: 'I Want to Know What Love Is', artist: 'Foreigner', releaseYear: 1984, genre: 'Rock Ballad', audioHint: 'Full gospel choir backing climax' },
      { id: 'trk_80_15', title: 'Separate Ways (Worlds Apart)', artist: 'Journey', releaseYear: 1983, genre: 'Rock', audioHint: 'Heavy synth sequencer and aggressive drums' },
      { id: 'trk_80_16', title: 'Hit Me with Your Best Shot', artist: 'Pat Benatar', releaseYear: 1980, genre: 'Pop Rock', audioHint: 'Crisp handclap drum groove and defiant hook' },
      { id: 'trk_80_17', title: 'Rock You Like a Hurricane', artist: 'Scorpions', releaseYear: 1984, genre: 'Heavy Metal', audioHint: 'German hard rock powerhouse riff' },
      { id: 'trk_80_18', title: 'Another One Bites the Dust', artist: 'Queen', releaseYear: 1980, genre: 'Funk Rock', audioHint: 'John Deacon signature disco bassline' },
      { id: 'trk_80_19', title: 'Sharp Dressed Man', artist: 'ZZ Top', releaseYear: 1983, genre: 'Blues Rock', audioHint: 'Texas boogie synthesizers and fuzzy slide guitars' },
      { id: 'trk_80_20', title: 'Kickstart My Heart', artist: 'Mötley Crüe', releaseYear: 1989, genre: 'Hair Metal', audioHint: 'Guitar whining motorcycle rev intro' },
      { id: 'trk_80_21', title: 'Rebel Yell', artist: 'Billy Idol', releaseYear: 1983, genre: 'Post-Punk', audioHint: 'More, more, more high octane punk drive' },
      { id: 'trk_80_22', title: 'Crazy Train', artist: 'Ozzy Osbourne', releaseYear: 1980, genre: 'Heavy Metal', audioHint: 'All aboard! Randy Rhoads master tapping' },
      { id: 'trk_80_23', title: 'Photograph', artist: 'Def Leppard', releaseYear: 1983, genre: 'Hard Rock', audioHint: 'Mutt Lange polished stadium backing vocals' },
      { id: 'trk_80_24', title: 'Sister Christian', artist: 'Night Ranger', releaseYear: 1983, genre: 'Power Ballad', audioHint: 'You’re motoring! Delicate piano into monster drums' },
      { id: 'trk_80_25', title: 'Alone', artist: 'Heart', releaseYear: 1987, genre: 'Power Ballad', audioHint: 'Ann Wilson operatic vocal power explosion' },
      { id: 'trk_80_26', title: 'Welcome to the Jungle', artist: 'Guns N’ Roses', releaseYear: 1987, genre: 'Hard Rock', audioHint: 'Echoing delay guitar and Axl serpent screech' },
      { id: 'trk_80_27', title: 'Born in the U.S.A.', artist: 'Bruce Springsteen', releaseYear: 1984, genre: 'Heartland Rock', audioHint: 'Thunderous snare drum and synthesizer pulse' },
      { id: 'trk_80_28', title: 'Cum On Feel the Noize', artist: 'Quiet Riot', releaseYear: 1983, genre: 'Glam Metal', audioHint: 'Girls rock your boys party anthem' },
      { id: 'trk_80_29', title: 'Run to You', artist: 'Bryan Adams', releaseYear: 1984, genre: 'Rock', audioHint: 'Jangling dark chorus guitar riff' },
      { id: 'trk_80_30', title: 'Radio Ga Ga', artist: 'Queen', releaseYear: 1984, genre: 'Synth Rock', audioHint: 'All we hear is double clap stadium rhythm' },
    ],
  },
  {
    id: 'theme_90s_pop_hiphop',
    name: '90s Pop, Hip-Hop & Dance Party',
    eraLabel: '1990s Throwbacks',
    description: 'Boy bands, girl groups, G-Funk grooves, and eurodance smashes.',
    icon: '📼',
    color: 'from-fuchsia-500 via-pink-500 to-purple-600',
    tracks: [
      { id: 'trk_90_1', title: 'I Want It That Way', artist: 'Backstreet Boys', releaseYear: 1999, genre: 'Teen Pop', audioHint: 'You are my fire, the one desire acoustic intro' },
      { id: 'trk_90_2', title: 'Wannabe', artist: 'Spice Girls', releaseYear: 1996, genre: 'Girl Power Pop', audioHint: 'Zig-a-zig-ah rap and upbeat piano roll' },
      { id: 'trk_90_3', title: 'No Scrubs', artist: 'TLC', releaseYear: 1999, genre: 'R&B Pop', audioHint: 'Acoustic guitar plucked riff and Left Eye energy' },
      { id: 'trk_90_4', title: '...Baby One More Time', artist: 'Britney Spears', releaseYear: 1998, genre: 'Dance-Pop', audioHint: 'Signature three-note piano chord intro' },
      { id: 'trk_90_5', title: 'Gangsta’s Paradise', artist: 'Coolio', releaseYear: 1995, genre: 'West Coast Hip-Hop', audioHint: 'Stevie Wonder Pastime Paradise string sample' },
      { id: 'trk_90_6', title: 'Waterfalls', artist: 'TLC', releaseYear: 1994, genre: 'R&B Soul', audioHint: 'Smooth horns and don’t go chasing warning chorus' },
      { id: 'trk_90_7', title: 'This Is How We Do It', artist: 'Montell Jordan', releaseYear: 1995, genre: 'Hip-Hop Soul', audioHint: 'Slick Friday night party bassline' },
      { id: 'trk_90_8', title: 'Gettin’ Jiggy wit It', artist: 'Will Smith', releaseYear: 1997, genre: 'Pop Rap', audioHint: 'He’s the Greatest Dancer disco sample groove' },
      { id: 'trk_90_9', title: 'Say My Name', artist: 'Destiny’s Child', releaseYear: 1999, genre: 'R&B', audioHint: 'Staccato syncopated beat and vocal harmonies' },
      { id: 'trk_90_10', title: 'U Can’t Touch This', artist: 'MC Hammer', releaseYear: 1990, genre: 'Hip-Hop', audioHint: 'Rick James Super Freak bass sample and hammer time' },
      { id: 'trk_90_11', title: 'Ice Ice Baby', artist: 'Vanilla Ice', releaseYear: 1990, genre: 'Hip-Hop', audioHint: 'Queen & Bowie Under Pressure bassline bounce' },
      { id: 'trk_90_12', title: 'What Is Love', artist: 'Haddaway', releaseYear: 1993, genre: 'Eurodance', audioHint: 'Baby don’t hurt me head-bobbing club beat' },
      { id: 'trk_90_13', title: 'Rhythm Is a Dancer', artist: 'Snap!', releaseYear: 1992, genre: 'Eurodance', audioHint: 'Iconic rave synth arpeggio and female vocal' },
      { id: 'trk_90_14', title: 'Barbie Girl', artist: 'Aqua', releaseYear: 1997, genre: 'Bubblegum Dance', audioHint: 'Life in plastic, it’s fantastic playful hook' },
      { id: 'trk_90_15', title: 'All Star', artist: 'Smash Mouth', releaseYear: 1999, genre: 'Pop Rock', audioHint: 'Somebody once told me the world is gonna roll me' },
      { id: 'trk_90_16', title: 'Tearin’ Up My Heart', artist: '*NSYNC', releaseYear: 1997, genre: 'Teen Pop', audioHint: 'Driving dance beat and Justin/JC dual lead' },
      { id: 'trk_90_17', title: 'Genie in a Bottle', artist: 'Christina Aguilera', releaseYear: 1999, genre: 'Teen Pop', audioHint: 'Middle-eastern synth bell loop and powerhouse vocals' },
      { id: 'trk_90_18', title: 'MMMBop', artist: 'Hanson', releaseYear: 1997, genre: 'Pop', audioHint: 'Sunny upbeat acoustic pop scat chorus' },
      { id: 'trk_90_19', title: 'Shoop', artist: 'Salt-N-Pepa', releaseYear: 1993, genre: 'Hip-Hop', audioHint: 'Here I go, here I go, here I go again flow' },
      { id: 'trk_90_20', title: 'Tubthumping', artist: 'Chumbawamba', releaseYear: 1997, genre: 'Pub Pop', audioHint: 'I get knocked down, but I get up again' },
      { id: 'trk_90_21', title: 'Man! I Feel Like a Woman!', artist: 'Shania Twain', releaseYear: 1997, genre: 'Country Pop', audioHint: 'Let’s go girls! and glam guitar lick' },
      { id: 'trk_90_22', title: 'Jump Around', artist: 'House of Pain', releaseYear: 1992, genre: 'Hip-Hop', audioHint: 'Ear-piercing horn shriek and pack it up pack it in' },
      { id: 'trk_90_23', title: 'Wonderwall', artist: 'Oasis', releaseYear: 1995, genre: 'Britpop', audioHint: 'Strummed acoustic guitar in Em7 and cello swell' },
      { id: 'trk_90_24', title: 'Basket Case', artist: 'Green Day', releaseYear: 1994, genre: 'Punk Rock', audioHint: 'Do you have the time to listen to me whine' },
      { id: 'trk_90_25', title: 'Semi-Charmed Life', artist: 'Third Eye Blind', releaseYear: 1997, genre: 'Alt Rock', audioHint: 'Doo doo doo rapid-fire upbeat chorus' },
      { id: 'trk_90_26', title: 'Livin’ la Vida Loca', artist: 'Ricky Martin', releaseYear: 1999, genre: 'Latin Pop', audioHint: 'Brass fanfare and salsa percussion drive' },
      { id: 'trk_90_27', title: 'You Oughta Know', artist: 'Alanis Morissette', releaseYear: 1995, genre: 'Alt Rock', audioHint: 'Flea bassline into blistering angry rock chorus' },
      { id: 'trk_90_28', title: 'C’mon N’ Ride It (The Train)', artist: 'Quad City DJ’s', releaseYear: 1996, genre: 'Miami Bass', audioHint: 'Choo-choo train whistle and rolling bass' },
      { id: 'trk_90_29', title: 'Fly', artist: 'Sugar Ray', releaseYear: 1997, genre: 'Reggae Rock', audioHint: 'I just wanna fly, sun-soaked melodic bounce' },
      { id: 'trk_90_30', title: 'Believe', artist: 'Cher', releaseYear: 1998, genre: 'Dance-Pop', audioHint: 'Historic auto-tuned vocal and euro club bass' },
    ],
  },
  {
    id: 'theme_2000s_bangers',
    name: '2000s Pop & Millennium Anthems',
    eraLabel: '2000s Hits',
    description: 'The defining crossover pop, alternative rock, and club bangers of the 2000s.',
    icon: '💿',
    color: 'from-cyan-500 via-blue-600 to-indigo-600',
    tracks: [
      { id: 'trk_00_1', title: 'Mr. Brightside', artist: 'The Killers', releaseYear: 2004, genre: 'Indie Rock', audioHint: 'Coming out of my cage arpeggio guitar' },
      { id: 'trk_00_2', title: 'Hey Ya!', artist: 'OutKast', releaseYear: 2003, genre: 'Funk Pop', audioHint: 'One, two, three, shake it like a Polaroid picture' },
      { id: 'trk_00_3', title: 'Crazy in Love', artist: 'Beyoncé feat. Jay-Z', releaseYear: 2003, genre: 'R&B Pop', audioHint: 'Chi-Lites blaring brass horn fanfare' },
      { id: 'trk_00_4', title: 'Since U Been Gone', artist: 'Kelly Clarkson', releaseYear: 2004, genre: 'Power Pop', audioHint: 'Whispered verse into thunderous stadium guitar drop' },
      { id: 'trk_00_5', title: 'Yeah!', artist: 'Usher feat. Lil Jon & Ludacris', releaseYear: 2004, genre: 'Crunk&B', audioHint: 'Lil Jon "Peace up, A-Town down" and synths' },
      { id: 'trk_00_6', title: 'Toxic', artist: 'Britney Spears', releaseYear: 2003, genre: 'Dance-Pop', audioHint: 'Bollywood high violin loop and surf guitar' },
      { id: 'trk_00_7', title: 'In the End', artist: 'Linkin Park', releaseYear: 2000, genre: 'Nu-Metal', audioHint: 'Melancholy piano melody into heavy rap-rock drop' },
      { id: 'trk_00_8', title: 'Seven Nation Army', artist: 'The White Stripes', releaseYear: 2003, genre: 'Garage Rock', audioHint: 'Whammy-pedal semi-acoustic bass riff' },
      { id: 'trk_00_9', title: 'I Gotta Feeling', artist: 'Black Eyed Peas', releaseYear: 2009, genre: 'Electro Pop', audioHint: 'David Guetta synth build and party anticipation' },
      { id: 'trk_00_10', title: 'Sugar, We’re Goin Down', artist: 'Fall Out Boy', releaseYear: 2005, genre: 'Pop Punk', audioHint: 'Drop-D crunch guitars and loaded god complex' },
      { id: 'trk_00_11', title: 'Complicated', artist: 'Avril Lavigne', releaseYear: 2002, genre: 'Pop Rock', audioHint: 'Skater tie acoustic intro and chill out hook' },
      { id: 'trk_00_12', title: 'Hips Don’t Lie', artist: 'Shakira feat. Wyclef Jean', releaseYear: 2006, genre: 'Latin Pop', audioHint: 'Baila en la calle salsa horns and Shakira vibrato' },
      { id: 'trk_00_13', title: 'Ignition (Remix)', artist: 'R. Kelly', releaseYear: 2002, genre: 'R&B', audioHint: 'Bounce bounce bounce hot and fresh out the kitchen' },
      { id: 'trk_00_14', title: 'Kryptonite', artist: '3 Doors Down', releaseYear: 2000, genre: 'Post-Grunge', audioHint: 'Fingerpicked clean intro into power chords' },
      { id: 'trk_00_15', title: 'Hot in Herre', artist: 'Nelly', releaseYear: 2002, genre: 'Hip-Hop', audioHint: 'Chuck Brown go-go guitar loop and take off all your clothes' },
      { id: 'trk_00_16', title: 'Sk8er Boi', artist: 'Avril Lavigne', releaseYear: 2002, genre: 'Pop Punk', audioHint: 'He was a boy, she was a girl speed chords' },
      { id: 'trk_00_17', title: 'Boulevard of Broken Dreams', artist: 'Green Day', releaseYear: 2004, genre: 'Alt Rock', audioHint: 'Tremolo acoustic guitar intro and lone walker anthem' },
      { id: 'trk_00_18', title: 'Umbrella', artist: 'Rihanna feat. Jay-Z', releaseYear: 2007, genre: 'R&B Pop', audioHint: 'Apple GarageBand Vintage Funk drum kit and ella-ella' },
      { id: 'trk_00_19', title: 'Hollaback Girl', artist: 'Gwen Stefani', releaseYear: 2004, genre: 'Hip-Hop Pop', audioHint: 'Marching band drumline and B-A-N-A-N-A-S chant' },
      { id: 'trk_00_20', title: 'Poker Face', artist: 'Lady Gaga', releaseYear: 2008, genre: 'Electropop', audioHint: 'Mum-mum-mum-mah vocal synth hook' },
      { id: 'trk_00_21', title: 'Lose Yourself', artist: 'Eminem', releaseYear: 2002, genre: 'Hip-Hop', audioHint: 'Tense piano chords and mom’s spaghetti lyrics' },
      { id: 'trk_00_22', title: 'Yellow', artist: 'Coldplay', releaseYear: 2000, genre: 'Alt Rock', audioHint: 'Warm open-tuning electric guitar strum' },
      { id: 'trk_00_23', title: 'Sex on Fire', artist: 'Kings of Leon', releaseYear: 2008, genre: 'Indie Rock', audioHint: 'Reverberant Southern rock guitar shimmer' },
      { id: 'trk_00_24', title: 'In Da Club', artist: '50 Cent', releaseYear: 2003, genre: 'Hip-Hop', audioHint: 'Dr. Dre sinister string and horn club beat' },
      { id: 'trk_00_25', title: 'Bye Bye Bye', artist: '*NSYNC', releaseYear: 2000, genre: 'Pop', audioHint: 'Dramatic synth strings and puppet on string dance' },
      { id: 'trk_00_26', title: 'She Will Be Loved', artist: 'Maroon 5', releaseYear: 2002, genre: 'Pop Rock', audioHint: 'Rain-soaked acoustic ballad and high falsetto' },
      { id: 'trk_00_27', title: 'Low', artist: 'Flo Rida feat. T-Pain', releaseYear: 2007, genre: 'Hip-Hop', audioHint: 'Apple bottom jeans and boots with the fur' },
      { id: 'trk_00_28', title: 'Bring Me to Life', artist: 'Evanescence', releaseYear: 2003, genre: 'Nu-Metal', audioHint: 'Haunting piano into wake me up inside vocal scream' },
      { id: 'trk_00_29', title: 'Bleeding Love', artist: 'Leona Lewis', releaseYear: 2007, genre: 'Pop Ballad', audioHint: 'Pumping church organ synth and powerhouse refrain' },
      { id: 'trk_00_30', title: 'Just Dance', artist: 'Lady Gaga', releaseYear: 2008, genre: 'Electropop', audioHint: 'RedOne driving synth chords and da-da-doo-doo' },
    ],
  },
  {
    id: 'theme_motown_funk',
    name: 'Motown, Soul & Disco Classics',
    eraLabel: '1970s Soul & Disco',
    description: 'Timeless grooves, golden brass lines, and pure feel-good dancefloor soul.',
    icon: '✨',
    color: 'from-yellow-500 via-amber-500 to-orange-500',
    tracks: [
      { id: 'trk_mt_1', title: 'September', artist: 'Earth, Wind & Fire', releaseYear: 1978, genre: 'Disco Funk', audioHint: 'Do you remember the 21st night of September brass' },
      { id: 'trk_mt_2', title: 'Superstition', artist: 'Stevie Wonder', releaseYear: 1972, genre: 'Funk', audioHint: 'Funkiest Clavinet riff in recorded music history' },
      { id: 'trk_mt_3', title: 'Stayin’ Alive', artist: 'Bee Gees', releaseYear: 1977, genre: 'Disco', audioHint: 'Strutting bass groove and Barry Gibb falsetto' },
      { id: 'trk_mt_4', title: 'I Want You Back', artist: 'The Jackson 5', releaseYear: 1969, genre: 'Motown Pop', audioHint: 'Glissando piano run into legendary slap bass' },
      { id: 'trk_mt_5', title: 'Dancing Queen', artist: 'ABBA', releaseYear: 1976, genre: 'Europop', audioHint: 'Gliding piano keyboard intro and Friday night lights' },
      { id: 'trk_mt_6', title: 'Respect', artist: 'Aretha Franklin', releaseYear: 1967, genre: 'Soul', audioHint: 'R-E-S-P-E-C-T spellout and blazing sax solo' },
      { id: 'trk_mt_7', title: 'Le Freak', artist: 'Chic', releaseYear: 1978, genre: 'Disco', audioHint: 'Nile Rodgers signature chucking guitar groove' },
      { id: 'trk_mt_8', title: 'Ain’t No Mountain High Enough', artist: 'Marvin Gaye & Tammi Terrell', releaseYear: 1967, genre: 'Motown', audioHint: 'Uplifting string orchestra and dynamic call-response' },
      { id: 'trk_mt_9', title: 'Celebration', artist: 'Kool & The Gang', releaseYear: 1980, genre: 'Post-Disco', audioHint: 'Yahoo! Celebrate good times come on' },
      { id: 'trk_mt_10', title: 'I Will Survive', artist: 'Gloria Gaynor', releaseYear: 1978, genre: 'Disco', audioHint: 'Piano arpeggio into four-on-the-floor defiance anthem' },
      { id: 'trk_mt_11', title: 'Sir Duke', artist: 'Stevie Wonder', releaseYear: 1976, genre: 'Soul Funk', audioHint: 'Complex unison brass melody lick' },
      { id: 'trk_mt_12', title: 'My Girl', artist: 'The Temptations', releaseYear: 1964, genre: 'Motown', audioHint: 'Ascending bass notes and two-finger guitar riff' },
      { id: 'trk_mt_13', title: 'Play That Funky Music', artist: 'Wild Cherry', releaseYear: 1976, genre: 'Funk Rock', audioHint: 'White boy lay down that boogie guitar hook' },
      { id: 'trk_mt_14', title: 'Give It to Me Baby', artist: 'Rick James', releaseYear: 1981, genre: 'Funk', audioHint: 'Heavy slap bass and horn accents' },
      { id: 'trk_mt_15', title: 'Signed, Sealed, Delivered I’m Yours', artist: 'Stevie Wonder', releaseYear: 1970, genre: 'Soul', audioHint: 'Sitar guitar hook and upbeat soul horns' },
      { id: 'trk_mt_16', title: 'Brick House', artist: 'Commodores', releaseYear: 1977, genre: 'Funk', audioHint: 'Mighty-mighty, just letting it all hang out' },
      { id: 'trk_mt_17', title: 'Don’t Leave Me This Way', artist: 'Thelma Houston', releaseYear: 1976, genre: 'Disco', audioHint: 'Simmering synth pads exploding into four-on-the-floor' },
      { id: 'trk_mt_18', title: 'Hot Stuff', artist: 'Donna Summer', releaseYear: 1979, genre: 'Disco Rock', audioHint: 'Rock guitar solos over driving synthesizer disco beat' },
      { id: 'trk_mt_19', title: 'Best of My Love', artist: 'The Emotions', releaseYear: 1977, genre: 'Disco R&B', audioHint: 'Joyous horn swells and sweet girl-group harmonies' },
      { id: 'trk_mt_20', title: 'Shining Star', artist: 'Earth, Wind & Fire', releaseYear: 1975, genre: 'Funk', audioHint: 'Staccato guitar licks and falsetto positivity' },
      { id: 'trk_mt_21', title: 'What’s Going On', artist: 'Marvin Gaye', releaseYear: 1971, genre: 'Soul', audioHint: 'Warm saxophone, jazz percussion and soothing vocals' },
      { id: 'trk_mt_22', title: 'Disco Inferno', artist: 'The Trammps', releaseYear: 1976, genre: 'Disco', audioHint: 'Burn baby burn! Searing brass and hi-hat drive' },
      { id: 'trk_mt_23', title: 'Let’s Groove', artist: 'Earth, Wind & Fire', releaseYear: 1981, genre: 'Post-Disco', audioHint: 'Vocoder robot voice into bouncing electro-funk' },
      { id: 'trk_mt_24', title: 'Boogie Wonderland', artist: 'Earth, Wind & Fire feat. The Emotions', releaseYear: 1979, genre: 'Disco', audioHint: 'Midnight strings and pulsing orchestra' },
      { id: 'trk_mt_25', title: 'Got to Be Real', artist: 'Cheryl Lynn', releaseYear: 1978, genre: 'Disco Funk', audioHint: 'Irresistible bass drop and soaring vocal run' },
      { id: 'trk_mt_26', title: 'You’re the First, the Last, My Everything', artist: 'Barry White', releaseYear: 1974, genre: 'Soul', audioHint: 'Deep velvet spoken intro into sweeping violins' },
      { id: 'trk_mt_27', title: 'ABC', artist: 'The Jackson 5', releaseYear: 1970, genre: 'Motown', audioHint: '1-2-3, simple as do-re-mi bubbly pop groove' },
      { id: 'trk_mt_28', title: 'Rock with You', artist: 'Michael Jackson', releaseYear: 1979, genre: 'Disco Pop', audioHint: 'Silky smooth drum groove and Rod Temperton chords' },
      { id: 'trk_mt_29', title: 'Could It Be I’m Falling in Love', artist: 'The Spinners', releaseYear: 1972, genre: 'Philly Soul', audioHint: 'Gentle glockenspiel and warm strings' },
      { id: 'trk_mt_30', title: 'Flashlight', artist: 'Parliament', releaseYear: 1977, genre: 'P-Funk', audioHint: 'Bernie Worrell analog Minimoog squelchy bass' },
    ],
  },
  {
    id: 'theme_country_classics',
    name: 'Country Legends & Roadhouse Anthems',
    eraLabel: 'Country Roadhouse',
    description: 'Stirring fiddles, pedal steels, outlaw anthems, and stadium sing-alongs.',
    icon: '🤠',
    color: 'from-amber-600 via-orange-600 to-yellow-600',
    tracks: [
      { id: 'trk_ct_1', title: 'Friends in Low Places', artist: 'Garth Brooks', releaseYear: 1990, genre: 'Country', audioHint: 'Beer glass clinking and I’m not big on social graces' },
      { id: 'trk_ct_2', title: 'Jolene', artist: 'Dolly Parton', releaseYear: 1973, genre: 'Country', audioHint: 'Fast-picked acoustic guitar pattern in C# minor' },
      { id: 'trk_ct_3', title: 'Ring of Fire', artist: 'Johnny Cash', releaseYear: 1963, genre: 'Country', audioHint: 'Mariachi trumpets over booming baritone boom-chicka-boom' },
      { id: 'trk_ct_4', title: 'The Gambler', artist: 'Kenny Rogers', releaseYear: 1978, genre: 'Story Country', audioHint: 'You’ve got to know when to hold ’em acoustic advice' },
      { id: 'trk_ct_5', title: 'Take Me Home, Country Roads', artist: 'John Denver', releaseYear: 1971, genre: 'Country Folk', audioHint: 'West Virginia, mountain mama banjo chords' },
      { id: 'trk_ct_6', title: 'Before He Cheats', artist: 'Carrie Underwood', releaseYear: 2005, genre: 'Country Rock', audioHint: 'Slashing electric guitar and Louisville Slugger lyrics' },
      { id: 'trk_ct_7', title: 'Boot Scootin’ Boogie', artist: 'Brooks & Dunn', releaseYear: 1991, genre: 'Honky-Tonk', audioHint: 'Line dance piano boogie shuffle' },
      { id: 'trk_ct_8', title: 'Chattahoochee', artist: 'Alan Jackson', releaseYear: 1992, genre: 'Country', audioHint: 'Fast chicken-picking Telecaster guitar lick' },
      { id: 'trk_ct_9', title: 'Wagon Wheel', artist: 'Darius Rucker', releaseYear: 2013, genre: 'Country', audioHint: 'Rock me mama like a wagon wheel fiddle' },
      { id: 'trk_ct_10', title: '9 to 5', artist: 'Dolly Parton', releaseYear: 1980, genre: 'Country Pop', audioHint: 'Typewriter key click rhythm and morning coffee' },
      { id: 'trk_ct_11', title: 'Save a Horse (Ride a Cowboy)', artist: 'Big & Rich', releaseYear: 2004, genre: 'Country Rap', audioHint: 'Honky-tonk acoustic strum into rap-rock delivery' },
      { id: 'trk_ct_12', title: 'Cruise', artist: 'Florida Georgia Line', releaseYear: 2012, genre: 'Bro-Country', audioHint: 'Drop-tailgate anthem and baby you a song' },
      { id: 'trk_ct_13', title: 'Folsom Prison Blues', artist: 'Johnny Cash', releaseYear: 1955, genre: 'Outlaw Country', audioHint: 'I hear the train a comin’ freight train guitar' },
      { id: 'trk_ct_14', title: 'Chicken Fried', artist: 'Zac Brown Band', releaseYear: 2008, genre: 'Country', audioHint: 'Cold beer on a Friday night harmony fiddle' },
      { id: 'trk_ct_15', title: 'On the Road Again', artist: 'Willie Nelson', releaseYear: 1980, genre: 'Country', audioHint: 'Harmonica train whistle and chugging acoustic rhythm' },
      { id: 'trk_ct_16', title: 'Achy Breaky Heart', artist: 'Billy Ray Cyrus', releaseYear: 1992, genre: 'Country Pop', audioHint: 'Two-step bassline that started a worldwide dance craze' },
      { id: 'trk_ct_17', title: 'Need You Now', artist: 'Lady A', releaseYear: 2009, genre: 'Country Pop', audioHint: 'Quarter after one, I’m all alone emotional piano' },
      { id: 'trk_ct_18', title: 'It’s Five O’Clock Somewhere', artist: 'Alan Jackson & Jimmy Buffett', releaseYear: 2003, genre: 'Island Country', audioHint: 'Steel drums, margarita lyrics and quitting time' },
      { id: 'trk_ct_19', title: 'Live Like You Were Dying', artist: 'Tim McGraw', releaseYear: 2004, genre: 'Country Ballad', audioHint: 'Skydiving and Rocky Mountain climbing lyrics' },
      { id: 'trk_ct_20', title: 'Should’ve Been a Cowboy', artist: 'Toby Keith', releaseYear: 1993, genre: 'Country', audioHint: 'Classic 90s honky-tonk guitar and Gene Autry shoutout' },
      { id: 'trk_ct_21', title: 'Tennessee Whiskey', artist: 'Chris Stapleton', releaseYear: 2015, genre: 'Country Soul', audioHint: 'Etta James inspired slow blues guitar and gritty pipes' },
      { id: 'trk_ct_22', title: 'Wide Open Spaces', artist: 'The Chicks', releaseYear: 1998, genre: 'Country', audioHint: 'Breezy fiddle intro and room to make big mistakes' },
      { id: 'trk_ct_23', title: 'I Walk the Line', artist: 'Johnny Cash', releaseYear: 1956, genre: 'Country', audioHint: 'Humming pitch before low boom-chick rhythm' },
      { id: 'trk_ct_24', title: 'Check Yes or No', artist: 'George Strait', releaseYear: 1995, genre: 'Country', audioHint: 'Elementary school playground romance guitar' },
      { id: 'trk_ct_25', title: 'Any Man of Mine', artist: 'Shania Twain', releaseYear: 1995, genre: 'Country Pop', audioHint: 'We Will Rock You foot stomp and fiddle response' },
      { id: 'trk_ct_26', title: 'She’s in Love with the Boy', artist: 'Trisha Yearwood', releaseYear: 1991, genre: 'Country', audioHint: 'Katie and Tommy sweet high-school love story' },
      { id: 'trk_ct_27', title: 'Stand by Your Man', artist: 'Tammy Wynette', releaseYear: 1968, genre: 'Country', audioHint: 'Famous vocal leap into soaring pedal steel' },
      { id: 'trk_ct_28', title: 'The Devil Went Down to Georgia', artist: 'The Charlie Daniels Band', releaseYear: 1979, genre: 'Southern Rock', audioHint: 'Fire on the mountain blistering fiddle duel' },
      { id: 'trk_ct_29', title: 'Whiskey River', artist: 'Willie Nelson', releaseYear: 1973, genre: 'Outlaw Country', audioHint: 'Don’t let her memory take my mind acoustic run' },
      { id: 'trk_ct_30', title: 'Forever and Ever, Amen', artist: 'Randy Travis', releaseYear: 1987, genre: 'Neotraditional Country', audioHint: 'Deep rich baritone and front porch porch swing fiddle' },
    ],
  },
  {
    id: 'theme_modern_chart',
    name: 'Modern Pop & Global Chart Toppers',
    eraLabel: '2010s & Today',
    description: 'Streaming mega-hits, synthwave retro bops, and stadium pop royalty.',
    icon: '⚡',
    color: 'from-emerald-500 via-teal-500 to-cyan-500',
    tracks: [
      { id: 'trk_md_1', title: 'Blinding Lights', artist: 'The Weeknd', releaseYear: 2019, genre: 'Synthwave', audioHint: 'Relentless retro 80s synthesizer pulse and city night drive' },
      { id: 'trk_md_2', title: 'Levitating', artist: 'Dua Lipa', releaseYear: 2020, genre: 'Nu-Disco', audioHint: 'Glittering cosmic disco bassline and space-age pop chant' },
      { id: 'trk_md_3', title: 'Uptown Funk', artist: 'Mark Ronson feat. Bruno Mars', releaseYear: 2014, genre: 'Funk Pop', audioHint: 'Don’t believe me just watch brass explosion' },
      { id: 'trk_md_4', title: 'As It Was', artist: 'Harry Styles', releaseYear: 2022, genre: 'Indie Pop', audioHint: 'A-ha inspired chime synth riff and intro chime' },
      { id: 'trk_md_5', title: 'Shake It Off', artist: 'Taylor Swift', releaseYear: 2014, genre: 'Pop', audioHint: 'Saxophone sample and high-energy cheer drumbeat' },
      { id: 'trk_md_6', title: 'Shape of You', artist: 'Ed Sheeran', releaseYear: 2017, genre: 'Pop Dancehall', audioHint: 'Plucked marimba loop and club meeting lyrics' },
      { id: 'trk_md_7', title: 'Rolling in the Deep', artist: 'Adele', releaseYear: 2010, genre: 'Soul Pop', audioHint: 'Dark acoustic stomping pulse and volcanic vocals' },
      { id: 'trk_md_8', title: 'Can’t Stop the Feeling!', artist: 'Justin Timberlake', releaseYear: 2016, genre: 'Nu-Disco', audioHint: 'Sunny bassline and got this feeling inside my bones' },
      { id: 'trk_md_9', title: 'Happy', artist: 'Pharrell Williams', releaseYear: 2013, genre: 'Neo Soul', audioHint: 'Double handclaps and clap along if you feel like a room without a roof' },
      { id: 'trk_md_10', title: 'Bad Romance', artist: 'Lady Gaga', releaseYear: 2009, genre: 'Electropop', audioHint: 'Rah-rah-ah-ah-ah monster synth chords' },
      { id: 'trk_md_11', title: 'Flowers', artist: 'Miley Cyrus', releaseYear: 2023, genre: 'Disco Pop', audioHint: 'I can buy myself flowers bassline interpolation' },
      { id: 'trk_md_12', title: 'Radioactive', artist: 'Imagine Dragons', releaseYear: 2012, genre: 'Dubstep Rock', audioHint: 'Acoustic guitar into earth-shattering electronic bass drop' },
      { id: 'trk_md_13', title: 'Shut Up and Dance', artist: 'WALK THE MOON', releaseYear: 2014, genre: 'Pop Rock', audioHint: 'Sparkling 80s new wave guitar into joyful refrain' },
      { id: 'trk_md_14', title: 'Stay', artist: 'The Kid LAROI & Justin Bieber', releaseYear: 2021, genre: 'Pop Punk Synth', audioHint: 'Rapid synthesizer arpeggio and hyper-speed hook' },
      { id: 'trk_md_15', title: 'Good 4 U', artist: 'Olivia Rodrigo', releaseYear: 2021, genre: 'Pop Punk', audioHint: 'Sarcastic bass intro exploding into Paramore-style guitars' },
      { id: 'trk_md_16', title: 'About Damn Time', artist: 'Lizzo', releaseYear: 2022, genre: 'Disco Funk', audioHint: 'Flute breakdown and celebratory post-pandemic groove' },
      { id: 'trk_md_17', title: 'Watermelon Sugar', artist: 'Harry Styles', releaseYear: 2019, genre: 'Pop Rock', audioHint: 'Breezy electric guitar and summer fruit innuendo' },
      { id: 'trk_md_18', title: 'Counting Stars', artist: 'OneRepublic', releaseYear: 2013, genre: 'Pop Folk', audioHint: 'Acoustic fingerpicking into stomping dance-pop chorus' },
      { id: 'trk_md_19', title: 'Sunflower', artist: 'Post Malone & Swae Lee', releaseYear: 2018, genre: 'Hip-Hop Pop', audioHint: 'Dreamy synth pads and Spider-Verse melody' },
      { id: 'trk_md_20', title: 'Roar', artist: 'Katy Perry', releaseYear: 2013, genre: 'Power Pop', audioHint: 'Stomp-clap beat and eye of the tiger roar lyric' },
      { id: 'trk_md_21', title: 'Cheap Thrills', artist: 'Sia', releaseYear: 2016, genre: 'Dancehall Pop', audioHint: 'Tropical bounce rhythm and Friday night budget lyrics' },
      { id: 'trk_md_22', title: 'Locked Out of Heaven', artist: 'Bruno Mars', releaseYear: 2012, genre: 'New Wave Pop', audioHint: 'The Police inspired chopped guitar rhythm' },
      { id: 'trk_md_23', title: 'Dance Monkey', artist: 'Tones and I', releaseYear: 2019, genre: 'Electropop', audioHint: 'Quirky piano chords and distinctive raspy hook' },
      { id: 'trk_md_24', title: 'Espresso', artist: 'Sabrina Carpenter', releaseYear: 2024, genre: 'Nu-Disco Pop', audioHint: 'Say you can’t sleep, that’s that me espresso witty groove' },
      { id: 'trk_md_25', title: 'Believer', artist: 'Imagine Dragons', releaseYear: 2017, genre: 'Alt Pop', audioHint: 'Pain! Hard-hitting tribal drums and vocal rhythm' },
      { id: 'trk_md_26', title: 'Sugar', artist: 'Maroon 5', releaseYear: 2014, genre: 'Funk Pop', audioHint: 'Prince inspired falsetto and wedding crasher bounce' },
      { id: 'trk_md_27', title: 'Firework', artist: 'Katy Perry', releaseYear: 2010, genre: 'Dance-Pop', audioHint: 'Do you ever feel like a plastic bag inspirational strings' },
      { id: 'trk_md_28', title: 'Old Town Road', artist: 'Lil Nas X feat. Billy Ray Cyrus', releaseYear: 2019, genre: 'Country Trap', audioHint: 'Nine Inch Nails banjo sample and horses in the back' },
      { id: 'trk_md_29', title: 'Anti-Hero', artist: 'Taylor Swift', releaseYear: 2022, genre: 'Synth-Pop', audioHint: 'It’s me, hi, I’m the problem, it’s me 80s drums' },
      { id: 'trk_md_30', title: 'Dynamite', artist: 'BTS', releaseYear: 2020, genre: 'Disco Pop', audioHint: 'Funk guitar and brass disco fireworks' },
    ],
  },
];

const BINGO_LETTERS: Array<'B' | 'I' | 'N' | 'G' | 'O'> = ['B', 'I', 'N', 'G', 'O'];

/**
 * Fisher-Yates array shuffle helper
 */
function shuffle<T>(arr: T[]): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Generates an authentic 5x5 Singer Bingo Jackpot Card for a specific player and round theme
 */
export function generateBingoCard(
  playerId: string,
  playerUsername: string,
  roundNumber: number,
  theme: MusicBingoGenreTheme,
  cardIndex: number = 0,
  costPoints: number = 0
): MusicBingoCard {
  const shuffledTracks = shuffle(theme.tracks);
  const cells: MusicBingoCell[] = [];

  // Need 24 songs (since center space 2,2 is FREE JAM)
  const selectedTracks: MusicBingoTrack[] = [];
  for (let i = 0; i < 24; i++) {
    selectedTracks.push(shuffledTracks[i % shuffledTracks.length]);
  }

  let trackPointer = 0;

  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      const letter = BINGO_LETTERS[col];
      const isCenter = row === 2 && col === 2;
      const cellId = `c_${roundNumber}_${cardIndex}_${row}_${col}`;

      if (isCenter) {
        cells.push({
          id: cellId,
          row,
          col,
          letter: 'N',
          title: 'FREE JAM SPACE',
          artist: 'ShowDrive Singer Bingo Jackpot',
          isFreeSpace: true,
          isDaubed: true, // Pre-stamped
          daubedAt: Date.now(),
        });
      } else {
        const track = selectedTracks[trackPointer++];
        cells.push({
          id: cellId,
          row,
          col,
          letter,
          songId: track.id,
          title: track.title,
          artist: track.artist,
          isFreeSpace: false,
          isDaubed: false,
        });
      }
    }
  }

  return {
    id: `card_${roundNumber}_${playerId}_${cardIndex}_${Date.now()}`,
    playerId,
    playerUsername,
    roundNumber,
    cardIndex,
    themeId: theme.id,
    themeName: theme.name,
    cells,
    isWinner: false,
    costPoints,
  };
}

/**
 * Validates whether a card has a winning BINGO pattern and confirms all daubed songs were called
 */
export function verifyBingoCard(
  card: MusicBingoCard,
  calledSongIds: Set<string>
): { hasBingo: boolean; pattern?: 'line' | 'four_corners' | 'x_pattern' | 'blackout'; invalidDaubs: string[] } {
  // Build a 5x5 grid of boolean flags (true if cell is daubed AND legally called or free space)
  const grid: boolean[][] = Array.from({ length: 5 }, () => Array(5).fill(false));
  const invalidDaubs: string[] = [];

  for (const cell of card.cells) {
    if (cell.isFreeSpace) {
      grid[cell.row][cell.col] = true;
    } else if (cell.isDaubed) {
      if (cell.songId && calledSongIds.has(cell.songId)) {
        grid[cell.row][cell.col] = true;
      } else {
        invalidDaubs.push(`${cell.title} - ${cell.artist}`);
      }
    }
  }

  // Check 1: Blackout (Full card)
  let isBlackout = true;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if (!grid[r][c]) {
        isBlackout = false;
        break;
      }
    }
    if (!isBlackout) break;
  }
  if (isBlackout) return { hasBingo: true, pattern: 'blackout', invalidDaubs };

  // Check 2: X-Pattern (Both main diagonals)
  const diag1 = grid[0][0] && grid[1][1] && grid[2][2] && grid[3][3] && grid[4][4];
  const diag2 = grid[0][4] && grid[1][3] && grid[2][2] && grid[3][1] && grid[4][0];
  if (diag1 && diag2) return { hasBingo: true, pattern: 'x_pattern', invalidDaubs };

  // Check 3: Four Corners
  if (grid[0][0] && grid[0][4] && grid[4][0] && grid[4][4]) {
    return { hasBingo: true, pattern: 'four_corners', invalidDaubs };
  }

  // Check 4: Any Single Line (Horizontal Rows)
  for (let r = 0; r < 5; r++) {
    if (grid[r][0] && grid[r][1] && grid[r][2] && grid[r][3] && grid[r][4]) {
      return { hasBingo: true, pattern: 'line', invalidDaubs };
    }
  }

  // Check 5: Any Single Line (Vertical Columns)
  for (let c = 0; c < 5; c++) {
    if (grid[0][c] && grid[1][c] && grid[2][c] && grid[3][c] && grid[4][c]) {
      return { hasBingo: true, pattern: 'line', invalidDaubs };
    }
  }

  // Check 6: Single Diagonal
  if (diag1 || diag2) {
    return { hasBingo: true, pattern: 'line', invalidDaubs };
  }

  return { hasBingo: false, invalidDaubs };
}
