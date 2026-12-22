import type { Analysis } from '../services/schemas.ts';

/** The built-in document Demo Mode analyses. With a Gemini key it is analysed live. */
export const DEMO_TITLE = 'Understanding Blockchain';

export const DEMO_DOCUMENT = `Introduction to Blockchain

A blockchain is a shared record of transactions that no single organisation controls. Thousands of computers, called nodes, each keep a full copy. Because everyone holds the same record, nobody can quietly change it.

Transactions. A transaction is an instruction to move value from one address to another, for example "Amara sends 2 coins to Ben". A transaction is only a request until the network has accepted it.

Digital signatures. Every user holds a private key, which they keep secret, and a public key, which anyone can see. Signing a transaction with the private key produces a digital signature. Anyone can check the signature with the public key, which proves the owner approved the transaction, without the private key ever being revealed.

Wallets and keys. A wallet does not hold coins. It holds keys. The coins exist only as entries on the blockchain; the private key in the wallet is what lets you spend them. Lose the private key and the coins cannot be moved by anyone.

Hashes. A hash function turns any data into a short fixed-length fingerprint. The same input always gives the same hash, but changing a single character of the input changes the hash completely, and you cannot work backwards from the hash to the data.

Blocks. Transactions are grouped into blocks. Each block header contains the hash of the previous block. This is the "chain": if anyone alters an old block, its hash changes, the next block no longer points to it, and every later block is visibly broken.

Consensus. Because there is no central authority, the nodes need a way to agree on which block comes next. That agreement process is called consensus. Checking that a transaction is valid (right signature, enough balance) is something each node does alone. Consensus is the separate problem of getting thousands of nodes, some of which may be dishonest, to agree on one shared order of valid transactions.

Proof of Work. In Proof of Work, used by Bitcoin, computers called miners compete to solve a puzzle: find a number that makes the block's hash start with a required number of zeros. The puzzle is hard to solve but trivial to check. The winner adds the block and earns a reward. Rewriting history would mean redoing all that work faster than the rest of the network combined.

Proof of Stake. In Proof of Stake, used by Ethereum, validators lock up coins as a deposit, called a stake. The protocol picks validators to propose and confirm blocks, weighted by stake. A validator who cheats loses part of the deposit, which is called slashing. It secures the chain with money at risk instead of electricity.`;

/** Curated analysis of the document above. Used when Gemini is unavailable, and labelled as cached wherever it is shown. */
export const DEMO_ANALYSIS: Analysis = {
  topic: 'Blockchain',
  summary: 'How a blockchain lets thousands of computers that do not trust each other keep one shared, tamper-evident record: transactions signed with keys, grouped into hash-linked blocks, and ordered by consensus.',
  objectives: [
    'Explain what a transaction is and how a signature proves who approved it',
    'Describe how hashes link blocks so that tampering is visible',
    'Explain what consensus is for and how it differs from validating a transaction',
    'Compare Proof of Work and Proof of Stake',
  ],
  concepts: [
    {
      title: 'Transactions', difficulty: 1, prerequisites: [], related: ['Digital signatures', 'Wallets and keys'], terms: ['address', 'node', 'pending'],
      description: 'A transaction is a signed instruction to move value from one address to another. It is only a request until the network accepts it into a block.',
      kit: {
        simple: 'A transaction is a message that says "move this much from my address to that address". You send the message to the network. It only counts once the network has written it into the shared record.',
        analogy: { title: 'A cheque, not cash', text: 'Handing someone cash is instant. A transaction is more like writing a cheque: it states who pays whom and how much, you sign it, and it only becomes real once the bank has processed it. On a blockchain, "the bank" is the whole network.' },
        steps: ['You write the instruction: sender, receiver, amount.', 'You sign it with your private key.', 'You broadcast it to the nodes.', 'Each node checks the signature and your balance.', 'It waits as "pending" until it is included in a block.'],
        diagram: [{ label: 'Create', detail: 'Sender, receiver, amount' }, { label: 'Sign', detail: 'Private key approves it' }, { label: 'Broadcast', detail: 'Sent to every node' }, { label: 'Validate', detail: 'Signature and balance checked' }, { label: 'Include', detail: 'Written into a block' }],
        example: 'Amara wants to send Ben 2 coins. Her wallet builds the message "Amara → Ben, 2 coins", signs it, and sends it to the network. For a minute it shows as pending. Then a new block includes it and Ben\'s balance goes up.',
        compare: { left: { title: 'Bank transfer', points: ['The bank checks and records it', 'The bank can reverse it', 'Works during banking hours'] }, right: { title: 'Blockchain transaction', points: ['Every node checks it, the network records it', 'Cannot be reversed once confirmed', 'Works at any time'] } },
        keyPoints: ['A transaction is an instruction, not a transfer of a file', 'It must be signed by the sender', 'It is pending until a block includes it', 'Once confirmed it cannot be undone'],
        quiz: { prompt: 'Amara has broadcast a transaction but no block includes it yet. What is its status?', options: ['Pending: valid-looking, but not yet part of the record', 'Complete: Ben can already spend the coins', 'Rejected: it should have been instant', 'Stored only in Amara\'s wallet'], correctIndex: 0, explanation: 'Broadcasting only asks the network to include it. Until it is in a block it is pending.' },
        keyIdeas: ['an instruction to move value between addresses', 'signed by the sender', 'broadcast to the network of nodes', 'only final once included in a block'],
        misconception: 'A transaction is complete the moment you press send.',
      },
    },
    {
      title: 'Digital signatures', difficulty: 2, prerequisites: ['Transactions'], related: ['Wallets and keys'], terms: ['private key', 'public key', 'signature'],
      description: 'A digital signature is produced with a private key and checked with the matching public key. It proves the key\'s owner approved a transaction, without revealing the private key.',
      kit: {
        simple: 'You have two linked keys. The private key is secret and makes signatures. The public key is shared and checks them. If the signature checks out, everyone knows you approved the message, and you never had to show your secret.',
        analogy: { title: 'A wax seal only you can make', text: 'Picture a signet ring that presses a unique seal into wax. Everyone knows what your seal looks like, so anyone can check a letter came from you, but only the person wearing the ring can make it. The ring is the private key; knowing what the seal looks like is the public key.' },
        steps: ['You create a private key and its matching public key.', 'You sign the transaction using the private key.', 'You send the transaction and signature together.', 'Any node checks the signature against your public key.', 'A match proves you approved exactly this message.'],
        diagram: [{ label: 'Private key', detail: 'Secret, stays with you' }, { label: 'Sign', detail: 'Key + message → signature' }, { label: 'Send', detail: 'Message and signature' }, { label: 'Verify', detail: 'Checked with the public key' }, { label: 'Trusted', detail: 'Owner approved it' }],
        example: 'Amara signs "send Ben 2 coins". A node takes her public key and the signature and runs the check: it passes. If someone changed the amount to 20, the same signature would fail the check.',
        compare: { left: { title: 'Password', points: ['You send the secret itself to log in', 'Whoever sees it can reuse it', 'Proves you know the secret'] }, right: { title: 'Digital signature', points: ['The secret never leaves your device', 'A signature only fits one message', 'Proves you approved this exact message'] } },
        keyPoints: ['The private key signs; the public key verifies', 'The private key is never revealed', 'Change the message and the signature stops matching'],
        quiz: { prompt: 'What does a node need in order to check Amara\'s signature?', options: ['Her public key', 'Her private key', 'Her wallet password', 'Permission from a bank'], correctIndex: 0, explanation: 'Verification uses the public key. The private key is only ever used to sign.' },
        keyIdeas: ['a private key creates the signature', 'the public key lets anyone verify it', 'the private key is never shared', 'it proves the owner approved that exact transaction'],
        misconception: 'To verify a signature the network must know your private key.',
      },
    },
    {
      title: 'Wallets and keys', difficulty: 2, prerequisites: ['Digital signatures'], related: ['Transactions'], terms: ['wallet', 'seed phrase', 'address'],
      description: 'A wallet stores keys, not coins. Coins exist only as entries on the blockchain; the private key is what gives the power to spend them.',
      kit: {
        simple: 'A wallet is a keyring. Your coins are not inside it; they are entries on the blockchain. The wallet holds the private key that lets you move them. No key, no access.',
        analogy: { title: 'A key to a glass safe-deposit box', text: 'Imagine a wall of glass boxes anyone can look into. Your coins sit in your box in public view. The wallet is the only key to it. Lose the key and the coins are still there, visible to all, and locked for good.' },
        steps: ['The wallet generates a private key.', 'It derives the public key from it.', 'It derives your address from the public key.', 'People send coins to the address.', 'The wallet signs with the private key when you spend.'],
        diagram: [{ label: 'Private key', detail: 'Generated in the wallet' }, { label: 'Public key', detail: 'Derived from the private key' }, { label: 'Address', detail: 'Where coins are sent' }, { label: 'Blockchain', detail: 'Records the balance' }],
        example: 'Ben drops his phone in a lake. His coins are untouched on the blockchain. He restores the wallet on a new phone from his written-down seed phrase, which regenerates the same private key, and can spend again.',
        compare: { left: { title: 'Leather wallet', points: ['Holds the money itself', 'Lose it and the money is gone with it'] }, right: { title: 'Crypto wallet', points: ['Holds keys; money stays on the chain', 'Lose it but keep the seed phrase and nothing is lost'] } },
        keyPoints: ['Wallets hold keys, not coins', 'The address comes from the public key', 'Whoever has the private key controls the coins'],
        quiz: { prompt: 'Where are your coins actually stored?', options: ['As entries on the blockchain', 'Inside the wallet app', 'On the exchange\'s website', 'In your private key'], correctIndex: 0, explanation: 'The blockchain records balances. The wallet only holds the keys that can move them.' },
        keyIdeas: ['a wallet stores keys not coins', 'coins are recorded on the blockchain', 'the private key gives control to spend', 'losing the private key means losing access'],
        misconception: 'Coins are stored inside your wallet app.',
      },
    },
    {
      title: 'Hashes', difficulty: 2, prerequisites: [], related: ['Blocks'], terms: ['hash function', 'fingerprint'],
      description: 'A hash function turns any data into a short fixed-length fingerprint. The same input always gives the same hash, a tiny change gives a completely different one, and it cannot be reversed.',
      kit: {
        simple: 'A hash is a fingerprint for data. Feed in anything, a word or a whole book, and you get a short code. Change one letter and the code is completely different. You cannot turn the code back into the data.',
        analogy: { title: 'A blender for data', text: 'Put fruit in a blender and you get a smoothie. The same recipe gives the same smoothie every time; swap one strawberry and it tastes different; and you can never un-blend it back into whole fruit.' },
        steps: ['Take any input data.', 'Run it through the hash function.', 'Get a fixed-length output, the hash.', 'Change the input slightly and rerun.', 'The new hash is completely different.'],
        diagram: [{ label: 'Any data', detail: 'A word, a file, a block' }, { label: 'Hash function', detail: 'One-way maths' }, { label: 'Fingerprint', detail: 'Short, fixed length' }, { label: 'Compare', detail: 'Different hash = data changed' }],
        example: 'The hash of "hello" starts 2cf24d…. The hash of "hellp" starts 6f1b8f…. One letter changed and nothing about the two outputs looks related.',
        compare: { left: { title: 'Encryption', points: ['Two-way: can be decrypted with a key', 'Purpose: keep data secret'] }, right: { title: 'Hashing', points: ['One-way: cannot be reversed', 'Purpose: detect any change'] } },
        keyPoints: ['Same input, same hash', 'Tiny change, totally different hash', 'One-way: you cannot recover the input'],
        quiz: { prompt: 'You change one character in a document and hash it again. The new hash is…', options: ['Completely different', 'Different by one character', 'The same, because it is nearly the same document', 'Longer than before'], correctIndex: 0, explanation: 'Any change, however small, produces an unrelated-looking hash of the same length.' },
        keyIdeas: ['turns data into a fixed-length fingerprint', 'same input always gives the same output', 'small change produces a completely different hash', 'cannot be reversed'],
        misconception: 'A hash is a kind of encryption that can be decrypted.',
      },
    },
    {
      title: 'Blocks', difficulty: 3, prerequisites: ['Transactions', 'Hashes'], related: ['Consensus'], terms: ['block header', 'previous hash', 'chain'],
      description: 'Transactions are grouped into blocks. Each block header contains the hash of the previous block, so altering any old block visibly breaks every block after it.',
      kit: {
        simple: 'A block is a page of transactions. At the top of each page is the fingerprint of the page before. Change an old page and its fingerprint changes, so the next page no longer matches, and everyone can see the record was tampered with.',
        analogy: { title: 'Numbered pages sealed to each other', text: 'Think of a ledger where each page starts by quoting a stamp made from everything on the previous page. Rewrite page 10 and its stamp changes, so page 11\'s quote is wrong, then 12\'s, and so on. One edit breaks the whole book from that point.' },
        steps: ['Pending transactions are collected.', 'They are packed into a new block.', 'The block header records the previous block\'s hash.', 'The block itself is hashed.', 'The next block will store that hash in turn.'],
        diagram: [{ label: 'Block 1', detail: 'Hash: A1' }, { label: 'Block 2', detail: 'Prev: A1 · Hash: B7' }, { label: 'Block 3', detail: 'Prev: B7 · Hash: C4' }, { label: 'Tamper', detail: 'Edit block 2 → B7 changes → block 3 breaks' }],
        example: 'An attacker edits an old transaction in block 500 to pay themselves. Block 500\'s hash changes. Block 501 still stores the old hash, so it no longer links, and every node rejects the altered chain.',
        compare: { left: { title: 'Spreadsheet', points: ['Any cell can be edited silently', 'Rows are independent'] }, right: { title: 'Chain of blocks', points: ['An edit changes the block\'s hash', 'Each block depends on the one before'] } },
        keyPoints: ['A block is a batch of transactions', 'Each header stores the previous block\'s hash', 'Changing old data breaks every later link'],
        quiz: { prompt: 'Why does changing an old block break the chain?', options: ['Its hash changes, so the next block no longer points to it', 'Old blocks are deleted after a week', 'The transactions inside are encrypted', 'Miners are notified by email'], correctIndex: 0, explanation: 'Each block stores the previous block\'s hash. Change the data, the hash changes, the link fails.' },
        keyIdeas: ['a block groups transactions', 'each block contains the hash of the previous block', 'changing an old block changes its hash', 'which breaks all later blocks so tampering is visible'],
        misconception: 'Blocks are linked just by being numbered in order.',
      },
    },
    {
      title: 'Consensus', difficulty: 3, prerequisites: ['Blocks'], related: ['Proof of Work', 'Proof of Stake'], terms: ['node', 'agreement', 'validation'],
      description: 'Consensus is how nodes with no central authority agree on which block comes next. It is separate from validating a transaction: validation is a check each node does alone; consensus gets everyone to agree on one shared order.',
      kit: {
        simple: 'There is no boss deciding what goes into the record. Consensus is the set of rules that lets thousands of computers, some possibly dishonest, agree on the next block. Checking a transaction is valid is one job; agreeing on a single shared history is a different, harder one.',
        analogy: { title: 'A group agreeing on the meeting minutes', text: 'Ten people leave a meeting with slightly different notes. Each can check their own notes for obvious errors, which is validation. But they still need a rule for whose version becomes the official minutes, so they all end up with the same one. That rule is consensus.' },
        steps: ['Nodes each validate incoming transactions on their own.', 'Several nodes propose a candidate next block.', 'The consensus rule decides which candidate wins.', 'Every node adds the winning block.', 'All copies of the record now match.'],
        diagram: [{ label: 'Many nodes', detail: 'No one in charge' }, { label: 'Validate', detail: 'Each checks transactions alone' }, { label: 'Propose', detail: 'Competing next blocks' }, { label: 'Agree', detail: 'Consensus rule picks one' }, { label: 'One history', detail: 'Every copy matches' }],
        example: 'Two nodes each produce a valid block at nearly the same time, with the transactions in a different order. Both blocks are valid. Consensus is what makes the whole network settle on just one of them.',
        compare: { left: { title: 'Validation', points: ['One node, working alone', 'Asks: is this transaction allowed?', 'Checks signature and balance'] }, right: { title: 'Consensus', points: ['The whole network, together', 'Asks: which valid block is next?', 'Produces one shared order'] } },
        keyPoints: ['Consensus is agreement without a central authority', 'It is not the same as validating a transaction', 'It must work even if some nodes are dishonest', 'The result: every node holds the same history'],
        quiz: { prompt: 'Two different blocks are proposed, and every transaction in both is valid. What settles which one joins the chain?', options: ['The consensus mechanism', 'Transaction validation', 'Whichever node has the most transactions', 'The user who paid first'], correctIndex: 0, explanation: 'Validation already passed for both. Choosing one shared next block is exactly the job of consensus.' },
        keyIdeas: ['nodes must agree with no central authority', 'agreement is on which block comes next and the order of transactions', 'it is different from validating a single transaction', 'it must hold even when some nodes are dishonest'],
        misconception: 'Consensus is just each node checking that transactions are valid.',
      },
    },
    {
      title: 'Proof of Work', difficulty: 4, prerequisites: ['Consensus', 'Hashes'], related: ['Proof of Stake'], terms: ['miner', 'puzzle', 'difficulty', 'reward'],
      description: 'In Proof of Work, miners compete to find a number that makes the block\'s hash meet a target. It is hard to find and easy to check; the winner adds the block. Rewriting history means redoing the work faster than everyone else combined.',
      kit: {
        simple: 'Miners race to solve a puzzle by guessing numbers until the block\'s hash starts with enough zeros. Finding the answer takes huge effort; checking it takes an instant. The winner adds the block and earns a reward.',
        analogy: { title: 'A lottery where tickets cost electricity', text: 'Each guess is a lottery ticket paid for in electricity. More computing power buys more tickets. Anyone can verify the winning ticket at a glance. To cheat you would need to out-buy every other player put together.' },
        steps: ['A miner assembles a candidate block.', 'It adds a trial number, the nonce, and hashes the block.', 'If the hash misses the target it tries another number.', 'The first miner to hit the target broadcasts the block.', 'Other nodes verify it with a single hash and accept it.'],
        diagram: [{ label: 'Candidate block', detail: 'Transactions + nonce' }, { label: 'Hash', detail: 'Try a number' }, { label: 'Target met?', detail: 'No → try again' }, { label: 'Broadcast', detail: 'First solver wins' }, { label: 'Verify', detail: 'One hash to check' }],
        example: 'The target demands a hash starting with 19 zeros. A miner tries trillions of numbers. One finally works. It broadcasts the block; every other node hashes it once, sees the zeros, and accepts.',
        compare: { left: { title: 'Solving', points: ['Trillions of guesses', 'Costs real energy', 'Takes the network about ten minutes'] }, right: { title: 'Checking', points: ['One hash', 'Costs almost nothing', 'Takes a fraction of a second'] } },
        keyPoints: ['Miners compete to solve a hash puzzle', 'Hard to solve, trivial to verify', 'The cost of the work is what makes rewriting history impractical'],
        quiz: { prompt: 'What makes Proof of Work secure?', options: ['Rewriting history would need more computing work than the rest of the network combined', 'The puzzle answer is kept secret', 'Only approved companies may mine', 'Miners vote on each transaction'], correctIndex: 0, explanation: 'Security comes from cost: an attacker has to redo the work and outpace everyone else.' },
        keyIdeas: ['miners compete to solve a hash puzzle', 'hard to solve but easy to verify', 'the winner adds the block and gets a reward', 'rewriting history would require redoing the work'],
        misconception: 'The mining puzzle does useful computation, like processing the transactions.',
      },
    },
    {
      title: 'Proof of Stake', difficulty: 4, prerequisites: ['Consensus'], related: ['Proof of Work'], terms: ['validator', 'stake', 'slashing'],
      description: 'In Proof of Stake, validators lock up coins as a deposit. The protocol selects them, weighted by stake, to propose and confirm blocks; cheating forfeits part of the deposit. It secures the chain with money at risk rather than energy.',
      kit: {
        simple: 'Instead of burning electricity, validators put down a deposit of coins. The network picks among them to add the next block. Play fair and you earn a reward; cheat and you lose part of your deposit.',
        analogy: { title: 'A security deposit on a flat', text: 'A tenant who has paid a deposit has a reason to look after the flat: damage it and the landlord keeps the money. Validators behave because their own coins are the deposit.' },
        steps: ['A validator locks up coins as a stake.', 'The protocol selects a validator to propose a block.', 'Other validators check and attest to it.', 'Honest validators earn a reward.', 'A validator caught cheating is slashed.'],
        diagram: [{ label: 'Stake', detail: 'Lock coins as deposit' }, { label: 'Selected', detail: 'Chance weighted by stake' }, { label: 'Propose', detail: 'Add the next block' }, { label: 'Attest', detail: 'Others confirm it' }, { label: 'Reward or slash', detail: 'Honest earns, cheat loses' }],
        example: 'A validator with 32 staked coins signs two conflicting blocks to try to double-spend. The network sees both signatures, proves the cheat, and destroys part of the 32 coins.',
        compare: { left: { title: 'Proof of Work', points: ['Secured by energy spent', 'Miners need hardware', 'Attack cost: out-compute the network'] }, right: { title: 'Proof of Stake', points: ['Secured by coins at risk', 'Validators need a deposit', 'Attack cost: buy and then lose a huge stake'] } },
        keyPoints: ['Validators lock up a stake', 'Selection is weighted by stake', 'Cheating is punished by slashing', 'Uses far less energy than Proof of Work'],
        quiz: { prompt: 'What discourages a Proof of Stake validator from cheating?', options: ['They would lose part of their staked deposit', 'Their computer would overheat', 'A regulator would fine them', 'Nothing; it relies on trust'], correctIndex: 0, explanation: 'The stake is collateral. Provable cheating is punished by slashing it.' },
        keyIdeas: ['validators lock up coins as a stake', 'they are chosen to propose blocks weighted by stake', 'cheating leads to slashing of the deposit', 'security comes from money at risk rather than energy'],
        misconception: 'In Proof of Stake the richest validator always decides the next block.',
      },
    },
  ],
};

/** A deliberately partial teach-back, offered as a one-click sample in Demo Mode. */
export const DEMO_TEACH_BACK =
  'It is how all the computers in the network agree on what gets added next, since there is no one in charge. I think they do it by checking the transactions are valid.';
