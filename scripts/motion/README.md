# How the recorded moves are made

Layups, blocks, rebounds and the defensive slide are movements of real people. The game never runs these scripts: they made `public/models/humans/moves.bin`, and you only need them if you want to add a move.

| File | Job |
|---|---|
| `recordings.mjs` | Which seconds of which recording become a move |
| `retarget.mjs` | Copies a recording onto the skeleton of our players and writes `moves.bin` |

## Add or change a move

1. **Get the recordings** (once), into a folder outside the project:

   ```
   mkdir C:/recordings
   cd C:/recordings
   curl -LO https://huggingface.co/datasets/gbionics/cmu-fbx/resolve/main/animations/102_28.fbx
   curl -LO https://huggingface.co/datasets/gbionics/cmu-fbx/resolve/main/animations/124_05.fbx
   curl -LO https://huggingface.co/datasets/gbionics/cmu-fbx/resolve/main/animations/124_06.fbx
   ```

   The number is the person and the take: `124_06` is take 6 of person 124.

2. **Edit `recordings.mjs`**: which recording, and from which second to which.
3. **Build** (a few seconds):

   ```
   node scripts/motion/retarget.mjs C:/recordings
   ```

4. **Look at it**: run `npm run dev` and open `http://localhost:5190/src/game/characters/dev/moves.html`. It shows every move as a film strip.

The game decides where a player goes and how high they jump. That's why the script takes the path out of the recording and keeps only how the body moves.

## Where the recordings come from

The [Carnegie Mellon University Motion Capture Database](http://mocap.cs.cmu.edu). Its FAQ says: "The motion capture data may be copied, modified, or redistributed without permission." They ask projects to mention them:

> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

The `.fbx` files come from [a copy on Hugging Face](https://huggingface.co/datasets/gbionics/cmu-fbx). It repeats one more rule of CMU: you may use the recordings in something you sell, but you may not sell the recordings themselves.
