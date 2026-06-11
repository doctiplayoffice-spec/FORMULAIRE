import shutil
try:
    shutil.copy("/Users/mac/.gemini/antigravity/brain/eb349817-d3b1-4ef0-b709-e4ec288e10f6/media__1781189675171.png", "logo.png")
    print("Success")
except Exception as e:
    print("Error:", e)
