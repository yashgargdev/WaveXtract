# Contributing to WaveXtract

First off, thank you for considering contributing to WaveXtract! It's people like you who make it such a great tool for everyone.

## How Can I Contribute?

### Reporting Bugs
* Check the existing issues to see if the bug has already been reported.
* Open a new issue with a clear title and description, providing as much relevant information as possible, including your OS, Python version, and logs if possible.

### Suggesting Enhancements
* Open an issue describing the feature you'd like to see, explaining why it would be useful.

### Pull Requests
1. Fork the repository.
2. Create a branch for your changes (`git checkout -b feature/amazing-feature`).
3. Commit your changes (`git commit -m 'Add some amazing feature'`).
4. Push to the branch (`git push origin feature/amazing-feature`).
5. Open a Pull Request.

## Development Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/yashgargdev/WaveXtract.git
   cd WaveXtract
   ```
2. Make sure **Python 3.11+** and **FFmpeg** (`winget install Gyan.FFmpeg`) are installed.
3. Run the launcher in development mode (enables auto-reload on file changes):
   ```bash
   WaveXtract.bat --dev
   ```
   *(Or run `run.bat --dev` directly.)*

## Code Style
* Keep frontend design strictly matching **Material Design 3 (Material You)** guidelines.
* Run python style checks if appropriate and ensure clean, structured code blocks.
