#include "fwe/Engine.hpp"
#include <stdexcept>
namespace fwe {
void Engine::reset() {
  frame_ = 0; fighters_.assign(2, FighterState{});
  fighters_[0].position = {-80.0F, 0.0F}; fighters_[1].position = {80.0F, 0.0F};
  fighters_[0].facing = 1; fighters_[1].facing = -1;
}
void Engine::step() { ++frame_; }
const FighterState& Engine::player(std::size_t index) const {
  if (index >= fighters_.size()) throw std::out_of_range("fighter index");
  return fighters_[index];
}
}
