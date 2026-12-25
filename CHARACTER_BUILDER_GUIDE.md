# 🧩 Advanced Character Builder Guide

## Welcome to the Character Builder!

Transform your PNG VTuber from a simple image into a **realistic 2D animated character** with multiple layers that move and animate independently!

---

## 🎯 What is the Character Builder?

The Character Builder allows you to create a lifelike 2D character by separating it into individual layers:

- **Body Parts**: Body, neck, head
- **Facial Features**: Eyes (base + pupils), eyebrows, nose, mouth (closed/open)
- **Hair**: Front and back layers for depth
- **Accessories**: Glasses, hats, earrings, etc.
- **Effects**: Blush, sparkles, special effects

Each layer can be:
- ✅ Positioned independently
- ✅ Scaled and rotated
- ✅ Animated (bobbing, breathing, tracking)
- ✅ Shown/hidden based on state (talking, happy, etc.)

---

## 🚀 Quick Start

### Step 1: Enable Character Builder

1. Press `S` to open Settings
2. Go to **Character** tab (🧩 icon)
3. Toggle **Character Builder Mode** ON

### Step 2: Understand the Default Layers

The system starts with these pre-configured layers (back to front):

| Layer | Purpose | Z-Index |
|-------|---------|---------|
| Background | Optional background image | 0 |
| Body | Main torso/body | 10 |
| Neck | Neck connection | 20 |
| Head | Head base | 30 |
| Ears | Ears (if applicable) | 31 |
| Hair (Back) | Hair behind head | 32 |
| Eyes Base | Eye whites/base | 40 |
| Eye Pupils | Pupils (track mouse!) | 41 |
| Eyebrows | Eyebrows | 42 |
| Nose | Nose | 43 |
| Mouth (Closed) | Default mouth | 44 |
| Mouth (Open) | Talking mouth | 45 |
| Blush | Blush overlay | 46 |
| Hair (Front) | Hair in front | 50 |
| Accessories | Glasses, etc. | 60 |
| Effects | Special effects | 70 |
| Overlay | Top overlay | 80 |

### Step 3: Upload Your Images

1. **Select a layer** from the list (left side)
2. Click **Upload Image** button
3. Choose your PNG file (transparent background recommended)
4. Adjust position, scale, and rotation as needed

### Step 4: Position & Arrange

Use the property sliders to adjust each layer:

- **Opacity**: 0-100% visibility
- **Scale**: 0.1x - 3.0x size multiplier
- **Rotation**: -180° to +180°
- **X/Y Position**: -500px to +500px offset
- **Flip Horizontal/Vertical**: Mirror the layer

### Step 5: Configure Animations

Enable animations for realistic movement:

- ☑️ **Show Only When Talking** - For open mouth
- ☑️ **Hide When Talking** - For closed mouth
- ☑️ **Bob When Talking** - Head bobbing while speaking
- ☑️ **Breathe When Idle** - Subtle breathing animation
- ☑️ **Track Mouse (Eyes)** - Pupils follow cursor
- ☑️ **Animate on Happy** - React to happy expressions

---

## 🎨 Creating Your Character

### Recommended Workflow

#### 1. **Prepare Your Assets**

Export your character parts as separate transparent PNG files:

```
my-character/
├── body.png          # Torso/body
├── neck.png          # Neck
├── head.png          # Head shape
├── hair-back.png     # Hair behind
├── eyes-base.png     # Eye whites
├── eyes-pupils.png   # Just the pupils
├── eyebrows.png      # Eyebrows
├── nose.png          # Nose
├── mouth-closed.png  # Closed mouth
├── mouth-open.png    # Open/talking mouth
├── blush.png         # Blush (optional)
├── hair-front.png    # Hair in front
└── glasses.png       # Accessories (optional)
```

**Pro Tip:** Use an image editor like Photoshop, GIMP, or Clip Studio Paint to separate your character into layers.

#### 2. **Build from Back to Front**

Start with the bottom layers and work up:

1. **Body** - Upload and position
2. **Neck** - Align with body
3. **Head** - Position on neck
4. **Hair (Back)** - Behind head
5. **Eyes Base** - Position on face
6. **Eye Pupils** - Center in eyes, enable tracking
7. **Eyebrows** - Above eyes
8. **Nose** - Center of face
9. **Mouth (Closed)** - Default position, hide when talking
10. **Mouth (Open)** - Same position, show when talking
11. **Blush** - Cheeks, low opacity (60%)
12. **Hair (Front)** - In front of everything
13. **Accessories** - Glasses, etc.

#### 3. **Configure Talking Animation**

For realistic speech:

1. **Closed Mouth Layer**:
   - Upload closed mouth image
   - Enable "Hide When Talking"

2. **Open Mouth Layer**:
   - Upload open mouth image
   - Enable "Show Only When Talking"
   - Position exactly where closed mouth is

3. **Head Layer**:
   - Enable "Bob When Talking"
   - Set bob amount: 3-5px for subtle, 10-15px for exaggerated

#### 4. **Set Up Eye Tracking**

For eyes that follow the mouse:

1. **Eye Pupils Layer**:
   - Upload just the pupils (not the whole eye)
   - Enable "Track Mouse (Eyes)"
   - Position in center of eye whites
   - Fine-tune X/Y offset for perfect alignment

#### 5. **Add Breathing Life**

For idle breathing animation:

1. Select **Body** or **Head** layer
2. Enable "Breathe When Idle"
3. The layer will gently move up and down when not talking

---

## ⚙️ Layer Properties Explained

### Transform Properties

**Opacity (0-100%)**
- Controls transparency
- Use for blush, effects, subtle overlays
- 100% = fully opaque, 0% = invisible

**Scale (0.1x - 3.0x)**
- Resizes the layer
- Useful for adjusting proportions
- 1.0x = original size

**Rotation (-180° to 180°)**
- Rotates the layer
- Useful for tilting heads, angled accessories
- 0° = no rotation

**X/Y Position (-500px to 500px)**
- Fine-tune layer placement
- X = horizontal (left/right)
- Y = vertical (up/down)

**Flip Horizontal/Vertical**
- Mirrors the layer
- Useful for reusing asymmetric assets

### Animation Properties

**Show Only When Talking**
- Layer only visible during speech
- Perfect for open mouth
- Automatically toggles with microphone

**Hide When Talking**
- Layer hidden during speech
- Perfect for closed mouth
- Inverse of "Show Only When Talking"

**Bob When Talking**
- Smooth up/down movement while speaking
- Adjustable intensity (1-20px)
- Great for heads, bodies

**Bob Amount**
- How much the layer bobs (pixels)
- Recommended: 3-5px (subtle), 8-12px (animated)

**Breathe When Idle**
- Gentle breathing animation when not talking
- Automatic 4-second cycle
- Makes character feel alive

**Track Mouse (Eyes)**
- Layer follows mouse cursor
- Perfect for eye pupils
- Limited range for natural look

**Animate on Happy**
- React to happy facial expressions (if using camera)
- Future-proof for emotion system

---

## 🎭 Layer Management

### Reorder Layers

Change the visual stacking:

- **⬆️ Move Forward** - Bring closer to front
- **⬇️ Move Backward** - Push closer to back
- Layers render based on Z-Index (higher = front)

### Duplicate Layers

- **📋 Duplicate** - Copy a layer with all settings
- Useful for creating variations
- Rename to keep organized

### Delete Layers

- **🗑️ Delete** - Remove a layer permanently
- Confirm before deleting

### Add Custom Layers

- **+ Add Layer** - Create a new custom layer
- Starts as "Overlay" type
- Customize name and properties

### Enable/Disable Layers

- **👁️ Eye Icon** - Show layer
- **🚫 Hide Icon** - Hide layer without deleting
- Useful for testing different looks

---

## 💡 Pro Tips & Best Practices

### Image Preparation

1. **Use Transparent PNGs**
   - Transparent backgrounds are essential
   - Save at high resolution (1000px+ width recommended)
   - Export at same dimensions for consistency

2. **Consistent Art Style**
   - All layers should match in style and lighting
   - Same line weight and shading
   - Cohesive color palette

3. **Proper Alignment**
   - Export layers from the same canvas position
   - Use guides/grids in your art software
   - This minimizes position adjustments needed

### Animation Tips

1. **Mouth Sync**
   - Create multiple mouth shapes if desired
   - Add more layers for different phonemes
   - Closed, open, smile variants work well

2. **Eye Contact**
   - Keep pupils layer simple (just circles/ovals)
   - Don't include highlights in tracking layer
   - Put highlights on eyes base layer instead

3. **Natural Movement**
   - Subtle is better than exaggerated
   - Bob amount: 3-5px for realistic
   - Breathing keeps character alive

### Performance

1. **Optimize Image Sizes**
   - Don't use 4K images for small layers
   - 1000-2000px wide is plenty
   - Smaller files = smoother performance

2. **Hide Unused Layers**
   - Disable layers you're not using
   - Reduces rendering overhead
   - Speeds up the app

3. **Test Regularly**
   - Enable microphone and test talking
   - Check layer alignment at different scales
   - Preview with different backgrounds

---

## 🎬 Example Character Setups

### Minimal Setup (5 layers)

Perfect for getting started:

1. **Body** - Full body image
2. **Head** - Head with bob animation
3. **Eyes** - Eyes with tracking
4. **Mouth (Closed)** - Hide when talking
5. **Mouth (Open)** - Show when talking

### Standard Setup (10 layers)

Realistic and expressive:

1. Body
2. Neck
3. Head (bobbing)
4. Hair (Back)
5. Eyes Base
6. Eye Pupils (tracking)
7. Eyebrows
8. Mouth (Closed)
9. Mouth (Open)
10. Hair (Front)

### Advanced Setup (15+ layers)

Maximum expressiveness:

1. Background
2. Body (breathing)
3. Neck
4. Head (bobbing)
5. Ears
6. Hair (Back)
7. Eyes Base
8. Eye Pupils (tracking)
9. Eye Highlights (overlay)
10. Eyebrows (animated)
11. Nose
12. Mouth Closed
13. Mouth Open
14. Mouth Smile
15. Blush (multiply blend, happy trigger)
16. Hair (Front)
17. Glasses (accessories)
18. Special Effects

---

## 🔧 Troubleshooting

### "Layers not showing"
- ✅ Check layer is enabled (eye icon)
- ✅ Verify image uploaded successfully
- ✅ Check opacity is not 0%
- ✅ Ensure layer isn't off-screen (reset X/Y to 0)

### "Mouth not syncing"
- ✅ Closed mouth: "Hide When Talking" enabled
- ✅ Open mouth: "Show When Talking" enabled
- ✅ Both positioned at same coordinates
- ✅ Microphone is enabled in Audio tab

### "Eyes not tracking"
- ✅ "Track Mouse (Eyes)" enabled on pupils layer
- ✅ Pupils layer is separate from eyes base
- ✅ Character Builder mode is enabled

### "Head bobbing too much"
- ✅ Reduce "Bob Amount" to 3-5px
- ✅ Make sure only head layer has bobbing
- ✅ Not recommended on body layer

### "Performance is slow"
- ✅ Reduce image file sizes
- ✅ Disable unused layers
- ✅ Use fewer total layers
- ✅ Close other heavy applications

---

## 📐 Technical Details

### Layer Rendering

- Layers render in order of Z-Index (low to high)
- Each layer is a separate PNG image
- Transforms applied with CSS3 (hardware-accelerated)
- Animations run at 60fps

### Animation System

**Talking Detection**:
- Uses Web Audio API
- Microphone volume threshold
- Adaptive noise filtering
- 400ms hold time (adjustable)

**Eye Tracking**:
- Tracks global mouse position
- Calculates offset from center
- Limited range (±10px default)
- Smooth interpolation

**Breathing**:
- 4-second sine wave cycle
- 3px vertical movement
- Automatically pauses when talking

**Bobbing**:
- Synced with speech detection
- Sine wave at 100ms frequency
- Customizable intensity per layer

### Blend Modes

- **Normal**: Standard rendering
- **Multiply**: Darkens (good for shadows)
- **Screen**: Lightens (good for highlights)
- **Overlay**: Combines multiply and screen

---

## 🎓 Learning Resources

### Recommended Tools

**Image Editors**:
- **Photoshop** - Industry standard
- **Clip Studio Paint** - Great for anime/manga
- **GIMP** - Free alternative
- **Krita** - Free, digital painting focused

**Layer Separation**:
- Use selection tools to isolate parts
- Export each layer as separate PNG
- Maintain consistent canvas size

### Inspiration

Look at professional VTuber models for ideas:
- 2D Live2D models (layer structure)
- PNGTuber designs (simple but effective)
- Anime character sheets (expression references)

---

## 🆘 Need Help?

### Common Questions

**Q: How many layers should I use?**  
A: Start with 5-10, add more as needed. More layers = more control but more work.

**Q: What resolution should my images be?**  
A: 1000-2000px wide is ideal. Higher if zooming in a lot.

**Q: Can I use JPG instead of PNG?**  
A: PNG with transparency is strongly recommended. JPGs will have white backgrounds.

**Q: Do layers affect performance?**  
A: Yes, but modern GPUs handle dozens of layers easily. Optimize image sizes if laggy.

**Q: Can I save character presets?**  
A: Coming soon! Currently all layers save with your settings automatically.

---

## 🎉 You're Ready!

You now have everything you need to create an amazing 2D animated character!

**Next Steps**:
1. Enable Character Builder mode
2. Upload your first few layers
3. Experiment with positions and animations
4. Test with microphone speech
5. Refine and perfect your character

**Happy Character Building!** 🎭✨

---

*PNG VTuber v0.1.0 - Advanced Character Builder*
