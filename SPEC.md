# Wallpaper and screensaver using Noto emojis

I want to create a slightly dynamic wallpaper and screensaver set for my MacBook.
We will start with an HTML page, _the document_,
and then use Plash and WebViewScreenSaver to finish.
I don't know how to use Plash and WVSS yet.

## The document

The document consists of a number of Noto monochrome emojis that appear and disappear randomly on a plain background.
It starts with a blank background, and the emojis appear slowly one by one
at random places, with random sizes and at random angles.
Emojis should never overlap,
and each emoji should appear at a place where there is a relatively low density of emojis already.
The emojis also disappear at random.
The probabilities of an emoji appearing and disappearing at a given time
are functions of the local density of existing emojis.

### Emojis
Emojis are selected from a configurable list.
The list can contain duplicates, and that will increase the probability of the duplicated emoji appearing.
In order for me to be able to choose those emojis,
there should be a static HTML document that shows all the emojis and their "referents" (names, Unicode points, ...).

### Density
Density should take into account the size of the emojis.
I call "stable density" the density at which the probability of an emoji appearing or disappearing is the same.
The stable density should be configurable.

### Sizes and Angles
Bounds for the size and tilt angle of emojis should be configurable.
The distribution of the probabilities inside the bounds should be
somewhere between a normal and a uniform box distribution (beta?).

### Colours
The background and foreground colours should be configurable.
There is only one background colour, but there can be multiple foreground colours with duplicates.

### Speed
The fade speed at which the emojis appear and disappear,
as well as the frequency of their appearing and disappearing
are also random values configurable with a function similar to the one used for sizes and angles.
